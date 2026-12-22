import {
  ERUPTION,
  isInEruptionArea,
  allianceSearchResponseSchema,
  armyPower,
  checkCreateAlliance,
  checkMigration,
  checkUpgrade,
  cityStateSchema,
  createRng,
  decodeFog,
  FACTION_KEYS,
  FACTIONS,
  isPvpSafeZone,
  meResponseSchema,
  reportsResponseSchema,
  UNITS,
  worldResponseSchema,
  type CityState,
  type CompletedItem,
  type FactionBonuses,
  type MarchKind,
  type Rng,
  type TilePoint,
  type UnitStack,
  type UnitType,
  type World,
  type WorldResponse,
  levelOf,
  plotsOfType,
  freeBuildSlotCount,
  buildQueueInput,
  inventoryResponseSchema,
  type InventoryEntry,
  type ItemId,
  questClaimResponseSchema,
  questsResponseSchema,
  type QuestsResponse,
} from '@nusantarax/shared';
import { z } from 'zod';
import { allianceTag, type BotOptions, type Strategy } from './cli';
import { ApiFailure, GameClient } from './client';
import type { AllianceCoordinator } from './coordinator';
import type { SavedBot } from './credentials';
import {
  chooseCamp,
  staminaNow,
  chooseFortressTarget,
  chooseGather,
  chooseHealing,
  chooseMaterialRaid,
  eruptionStageNow,
  isEruptionDanger,
  choosePlayerTarget,
  chooseTraining,
  buildActionPath,
  chooseUpgrade,
  chooseChest,
  chooseFreeFinish,
  chooseAutoSettings,
  chooseBuilderUpgrade,
  chooseLodgeUpgrade,
  chooseMarketUpgrade,
  chooseMissingProduction,
  chooseTrade,
  msUntilFreeFinish,
  requestKey,
  spendableAfterHqReserve,
  chooseHqSpeedup,
  choosePack,
  combatTroops,
  precheckMarch,
  resourcesNow,
  shareOf,
  UPGRADE_PRIORITY,
  type KnownPower,
  chooseClaim,
  questTrainingNeed,
} from './decide';
import { chatLine, FORTRESS_NAMES, type ChatEvent } from './messages';
import type { Stats } from './stats';

/** Decision cycle: a random pause in this range (real time), at most one action per cycle. */
const CYCLE_MS: [number, number] = [5_000, 15_000];
/** Re-read the map every N cycles (it changes slowly). */
const WORLD_EVERY = 3;
const REPORTS_EVERY = 4;
/** Phase 11E: re-read the quests every N cycles (claims answer with the new view). */
const QUESTS_EVERY = 3;
const questsEnvelope = z.object({ quests: questsResponseSchema });
/** Re-read the inventory every N cycles (Phase 11B-2), and after every item use. */
const INVENTORY_EVERY = 3;
/** Wake-up margin into the free finish window (real ms). */
const FREE_FINISH_MARGIN_MS = 400;
/** Scout estimates older than this are not trusted (real ms). */
const ESTIMATE_FRESH_MS = 3 * 60_000;
const BOOST = { food: 100_000, obsidian: 100_000, sulfur: 50_000, geothermal: 20_000 };
const REFILL_BELOW = 20_000;
/** Raiders only raid players with at least this much power, and give each city a break. */
const PLAYER_RAID_MIN_POWER = 600;
const PLAYER_RAID_COOLDOWN_MS = 3 * 60_000;
/** Raiders join the fortress plan from this much power on. */
const FORTRESS_MIN_POWER = 1_500;

const PRODUCTION_KEYS = ['ash_farm', 'obsidian_mine', 'sulfur_refinery', 'geothermal_well', 'warehouse', 'barracks'] as const;
const COMBAT_TYPES: UnitType[] = ['infantry', 'vehicle', 'artillery'];

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });

/**
 * One test bot. It plays only through the public REST API and Socket.IO, like the browser
 * client; the dev endpoints are used only to mark the account as a bot and for --boost.
 */
export class Bot {
  readonly client: GameClient;
  readonly rng: Rng;
  username = '';
  city: CityState | null = null;
  data: WorldResponse | null = null;
  fog: Uint8Array | null = null;
  private bonuses: FactionBonuses | null = null;
  private cycleCount = 0;
  private known = new Map<string, KnownPower>();
  /** Last attack per player city (tile key) — raiders give a target a break between raids. */
  private lastRaid = new Map<string, number>();
  private lastRefill = 0;
  private inventory: InventoryEntry[] = [];
  private quests: QuestsResponse | null = null;
  /** Claims refused for now (lodge_full), retried after a while. */
  private claimSkip = new Map<string, number>();
  private inventoryCycle = -INVENTORY_EVERY;

  constructor(
    readonly index: number,
    readonly strategy: Strategy,
    readonly slot: string,
    readonly options: BotOptions,
    readonly world: World,
    readonly stats: Stats,
    readonly coordinator: AllianceCoordinator | null,
  ) {
    this.client = new GameClient(options.server);
    this.client.onRequest = () => stats.request();
    this.rng = createRng(`${options.seed}:${slot}`);
  }

  // ---------- Account ----------

  /** Logs in with saved credentials, or registers a new account; marks it as a bot. */
  async start(saved: SavedBot | undefined, save: (c: SavedBot) => void): Promise<void> {
    let ok = false;
    if (saved) {
      try {
        await this.client.call('POST', '/api/auth/login', null, { username: saved.username, password: saved.password });
        this.username = saved.username;
        ok = true;
      } catch (err) {
        if (!(err instanceof ApiFailure) || err.code !== 'invalid_credentials') throw err;
      }
    }
    if (!ok) {
      const password = Array.from({ length: 24 }, () => Math.floor(this.rng() * 36).toString(36)).join('');
      let username = this.slot;
      for (let attempt = 0; attempt < 5 && !ok; attempt++) {
        try {
          await this.client.call('POST', '/api/auth/register', null, { username, password });
          ok = true;
        } catch (err) {
          if (!(err instanceof ApiFailure) || err.code !== 'username_taken') throw err;
          username = `${this.slot}_${Math.floor(this.rng() * 0xffff).toString(16)}`.slice(0, 20);
        }
      }
      if (!ok) throw new Error(`could not register ${this.slot}`);
      this.username = username;
      save({ username, password });
    }
    const me = await this.client.call('GET', '/api/me', meResponseSchema);
    if (!me.player.faction) {
      const faction = FACTION_KEYS[this.index % FACTION_KEYS.length] ?? 'ember_clan';
      await this.client.call('POST', '/api/me/faction', null, { faction });
    }
    if (!me.player.isBot) await this.client.call('POST', '/api/dev/mark-bot', null, {});
    if (this.options.boost || this.options.boostRefill) await this.boost(true);

    const socket = this.client.connectSocket();
    socket.on('city:updated', (event) => {
      const parsed = cityStateSchema.safeParse(event.city);
      if (parsed.success) this.city = parsed.data;
      for (const item of event.completed) this.onCompleted(item);
    });
    await this.refreshCity();
  }

  private async boost(initial: boolean): Promise<void> {
    if (initial && !this.options.boost) return;
    if (!initial) {
      if (!this.options.boostRefill || Date.now() - this.lastRefill < 5 * 60_000 || !this.city) return;
      const now = resourcesNow(this.city, Date.now());
      if (Object.values(now).every((v) => v >= REFILL_BELOW)) return;
    }
    this.lastRefill = Date.now();
    await this.client.call('POST', '/api/dev/resources', null, BOOST);
    this.stats.add(initial ? 'action:boost' : 'action:boost_refill');
  }

  private onCompleted(item: CompletedItem): void {
    if (item.kind === 'march' && ['battle_won', 'battle_lost', 'fortress_captured', 'attack_cancelled'].includes(item.event)) {
      this.stats.add(`event:${item.event}`);
      if (item.event === 'fortress_captured') void this.announceCapture(item.target);
    }
    if (item.kind === 'defended') this.stats.add(`event:defended_${item.where}_${item.won ? 'won' : 'lost'}`);
    if (item.kind === 'survivors') {
      if (item.count > 0) this.stats.add(`event:survivors_${item.source}`, item.count);
      if (item.rejected > 0) this.stats.add('event:survivors_rejected', item.rejected);
    }
  }

  // ---------- Loop ----------

  async run(signal: AbortSignal): Promise<void> {
    // Stagger the bots so they do not all act at once.
    await sleep(this.rng() * CYCLE_MS[1], signal);
    while (!signal.aborted) {
      try {
        await this.cycle();
      } catch (err) {
        this.stats.add(`error:${err instanceof ApiFailure ? err.key : 'client'}`);
        if (!(err instanceof ApiFailure)) console.error(`[${this.username}]`, err);
      }
      let delay = CYCLE_MS[0] + this.rng() * (CYCLE_MS[1] - CYCLE_MS[0]);
      // Phase 11B-2: the builder wakes up for a free finish window (5 real s at TIME_SCALE 60).
      if (this.strategy === 'builder' && this.city) {
        const wait = msUntilFreeFinish(this.city, Date.now());
        if (wait !== null && wait + FREE_FINISH_MARGIN_MS < delay) delay = wait + FREE_FINISH_MARGIN_MS;
      }
      await sleep(delay, signal);
    }
  }

  private async refreshCity(): Promise<void> {
    this.city = await this.client.call('GET', '/api/city', cityStateSchema);
    this.bonuses = FACTIONS[this.city.faction].bonuses;
  }

  private worldCycle = -1;

  private async refreshWorld(): Promise<void> {
    this.worldCycle = this.cycleCount;
    this.data = await this.client.call('GET', '/api/world', worldResponseSchema);
    this.fog = decodeFog(this.data.fog, this.world);
  }

  private async refreshReports(): Promise<void> {
    const reports = await this.client.call('GET', '/api/reports', reportsResponseSchema);
    for (const r of reports.reports) {
      if (r.data.kind !== 'scout' || !r.data.city) continue;
      const key = `${r.data.target.x},${r.data.target.y}`;
      const atMs = Date.parse(r.createdAt);
      if ((this.known.get(key)?.atMs ?? 0) < atMs) this.known.set(key, { power: armyPower(r.data.city.troops), atMs });
    }
  }

  private async refreshInventory(): Promise<void> {
    this.inventoryCycle = this.cycleCount;
    this.inventory = (await this.client.call('GET', '/api/inventory', inventoryResponseSchema)).items;
  }

  /** One decision: read state, then at most one action. */
  async cycle(): Promise<void> {
    this.cycleCount++;
    await this.refreshCity();
    if (!this.data || this.cycleCount % WORLD_EVERY === 0) await this.refreshWorld();
    if (this.strategy === 'raider' && this.cycleCount % REPORTS_EVERY === 0) await this.refreshReports();
    if (this.cycleCount - this.inventoryCycle >= INVENTORY_EVERY) await this.refreshInventory();
    if (this.cycleCount % QUESTS_EVERY === 1) this.quests = (await this.client.call('GET', '/api/quests', questsEnvelope)).quests;
    await this.boost(false);
    // Phase 11B-2: how often both build slots are busy (second queue really used).
    if ((this.city?.queues.length ?? 0) >= 2) this.stats.add('state:two_build_slots');
    const action = await this.decide();
    if (action) this.stats.add(`action:${action}`);
  }

  // ---------- Decisions (each returns the action done, or null) ----------

  private async decide(): Promise<string | null> {
    const city = this.city as CityState;
    const amounts = resourcesNow(city, Date.now());

    // Phase 11C-2: survivors on the default priority with "Atur ulang otomatis" (the server re-plans).
    const auto = chooseAutoSettings(city);
    if (auto) return this.act('survivor_auto', () => this.client.call('POST', '/api/city/survivors/auto-settings', null, { ...auto, idempotencyKey: requestKey(this.rng) }));

    // Phase 11E: claim quest and chapter rewards (one per cycle, every bot).
    for (const [k, until] of this.claimSkip) if (until <= this.cycleCount) this.claimSkip.delete(k);
    const claim = chooseClaim(this.quests, new Set(this.claimSkip.keys()));
    if (claim) {
      try {
        const res = await this.client.call('POST', '/api/quests/claim', questClaimResponseSchema, { ...claim, idempotencyKey: requestKey(this.rng) });
        this.quests = res.quests;
        if (claim.kind === 'chapter') this.stats.add(`state:chapter_${claim.id}`);
        if (claim.kind === 'daily') this.stats.add(`state:daily_milestone_${claim.id}`);
        if (claim.kind === 'achievement') this.stats.add('state:achievement_tier');
        return 'claim';
      } catch (err) {
        // lodge_full (or a race): try again later; everything else counts as an error.
        this.claimSkip.set(claim.kind === 'daily' ? `daily:${this.quests?.daily?.day}:${claim.id}` : `${claim.kind}:${claim.id}`, this.cycleCount + 10);
        if (err instanceof ApiFailure && err.code === 'quest_blocked') this.stats.add(`skip:claim_${err.reason ?? 'unknown'}`);
        else this.stats.add(`error:${err instanceof ApiFailure ? err.key : 'client'}`);
      }
    }

    // Phase 11B-2: builder free finish / HQ speedups; packs and chests only when needed (everyone).
    const item = await this.itemStep(city, amounts);
    if (item) return item;

    // Phase 11D: one Ember Market trade when the next upgrade waits on one resource (suggestTrade).
    const trade = chooseTrade(city, amounts);
    if (trade) {
      const done = await this.act('trade', () => this.client.call('POST', '/api/city/market/trade', null, { from: trade.from, to: trade.to, amount: trade.amount, idempotencyKey: requestKey(this.rng) }));
      if (done) this.stats.add('state:market_received', trade.received);
      return done;
    }

    const heal = chooseHealing(city, amounts);
    if (heal) return this.act('heal', () => this.client.call('POST', '/api/city/healing', null, { items: heal }));

    const inLombok = isPvpSafeZone(city.zone);
    // HQ 6 in Lombok: stop sending marches and migrate as soon as they are all home.
    const preparingMigration = inLombok && !city.migrationUsed && levelOf(city.buildings, 'hq') >= 6;
    if (preparingMigration) {
      const check = checkMigration({ hqLevel: levelOf(city.buildings, 'hq'), used: city.migrationUsed, zone: city.zone, activeMarches: city.marches.length, incomingAttacks: city.incomingAttacks.length });
      if (check.ok) {
        const done = await this.act('migrate', () => this.client.call('POST', '/api/city/migrate', null, {}));
        await this.refreshWorld();
        return done;
      }
    }

    const alliance = await this.allianceStep(city, amounts);
    if (alliance) return alliance;

    // Gatherers and raiders grow the HQ until migration is possible (the builder follows the HUD
    // suggestions instead, which put new production before the HQ — Phase 11C-UI fix).
    const hq = city.buildings.find((b) => b.key === 'hq');
    if (this.strategy !== 'builder' && hq && hq.level < 6 && checkUpgrade({ buildings: city.buildings, ...buildQueueInput(city), amounts }, hq.id).ok) {
      return this.act('upgrade', () => this.client.call('POST', `/api/city/buildings/${hq.id}/upgrade`, null, {}));
    }

    // Phase 11C-2: Lodge rule of the simulation for every profile (the builder runs it inside
    // chooseBuilderUpgrade, after the HQ): raise it once natural arrivals stop, at most HQ − 1.
    if (this.strategy !== 'builder') {
      const lodge = chooseLodgeUpgrade(city, spendableAfterHqReserve(city, amounts));
      if (lodge) return this.act('upgrade_lodge', () => this.client.call('POST', buildActionPath(lodge), null, {}));
      const market = chooseMarketUpgrade(city, spendableAfterHqReserve(city, amounts));
      if (market) return this.act('upgrade_market', () => this.client.call('POST', buildActionPath(market), null, {}));
    }

    if (this.strategy === 'builder') return this.builder(city, amounts);
    if (this.strategy === 'gatherer') return this.gatherer(city, amounts, preparingMigration);
    return this.raider(city, amounts, preparingMigration);
  }

  /**
   * Phase 11B-2 item step. Builder: free finish, then `no_waste` auto speedup on an HQ upgrade with
   * more than an hour left, then a chest when short of build speedups. Everyone: a resource pack or
   * a Peti Bara only when the next choice waits for resources. Never more than one action.
   */
  private async itemStep(city: CityState, amounts: ReturnType<typeof resourcesNow>): Promise<string | null> {
    if (this.strategy === 'builder') {
      const slot = chooseFreeFinish(city, Date.now());
      if (slot !== null) return this.act('free_finish', () => this.client.call('POST', `/api/city/queue/${slot}/free-finish`, null, { idempotencyKey: requestKey(this.rng) }));
      const hq = chooseHqSpeedup(city, this.inventory, Date.now());
      if (hq) {
        const done = await this.act('speedup_hq', () =>
          this.client.call('POST', '/api/city/speedup/auto', null, { queue: { kind: 'build', slot: hq.slot }, mode: 'no_waste', expect: hq.plan.items, idempotencyKey: requestKey(this.rng) }),
        );
        if (done) this.stats.add('state:speedup_game_minutes', Math.round(hq.plan.totalSeconds / 60));
        await this.refreshInventory();
        return done;
      }
    }
    const pack = choosePack(city, amounts, this.inventory, UPGRADE_PRIORITY[this.strategy]);
    if (pack) return this.useItem('use_pack', pack);
    const chest = chooseChest(this.strategy, this.inventory, pack === null && chooseUpgrade(city, amounts, UPGRADE_PRIORITY[this.strategy]) === null);
    if (chest) return this.useItem('open_chest', chest);
    return null;
  }

  private async useItem(label: string, itemId: ItemId): Promise<string | null> {
    const done = await this.act(label, () => this.client.call('POST', '/api/inventory/use', null, { itemId, count: 1, idempotencyKey: requestKey(this.rng) }));
    await this.refreshInventory();
    return done;
  }

  private async act(name: string, fn: () => Promise<unknown>): Promise<string | null> {
    try {
      await fn();
      return name;
    } catch (err) {
      this.stats.add(`error:${err instanceof ApiFailure ? err.key : 'client'}`);
      return null;
    }
  }

  private builderUpgrade(city: CityState, amounts: ReturnType<typeof resourcesNow>) {
    const action = chooseBuilderUpgrade(city, amounts);
    return action ? this.act(action.kind, () => this.client.call('POST', buildActionPath(action), null, {})) : Promise.resolve(null);
  }

  private upgrade(city: CityState, amounts: ReturnType<typeof resourcesNow>, only?: readonly (typeof PRODUCTION_KEYS)[number][]) {
    const action = chooseMissingProduction(city, amounts) ?? chooseUpgrade(city, amounts, UPGRADE_PRIORITY[this.strategy], only);
    return action ? this.act(action.kind, () => this.client.call('POST', buildActionPath(action), null, {})) : Promise.resolve(null);
  }

  private train(city: CityState, amounts: ReturnType<typeof resourcesNow>, unitType?: UnitType) {
    const scouts = city.troops.filter((t) => t.unitType === 'scout').reduce((s, t) => s + t.count, 0);
    const type = unitType ?? (this.strategy === 'raider' && scouts < 5 ? 'scout' : (COMBAT_TYPES[Math.floor(this.rng() * COMBAT_TYPES.length)] as UnitType));
    const stack = chooseTraining(city, amounts, type, type === 'scout' ? 10 : Infinity);
    return stack ? this.act('train', () => this.client.call('POST', '/api/city/training', null, stack)) : Promise.resolve(null);
  }

  private async march(kind: MarchKind, target: TilePoint, troops: UnitStack[], label: string): Promise<string | null> {
    if (!this.data || !this.fog || !this.city) return null;
    // Ring of Fire: no new marches into or through the area during the warning and the eruption.
    const avoid = isEruptionDanger(eruptionStageNow(this.city, Date.now()));
    const check = precheckMarch(this.world, this.data, this.fog, this.city, this.bonuses, kind, target, troops, avoid);
    if (!check.ok) {
      this.stats.add(`skip:${check.reason}`);
      return null;
    }
    return this.act(label, () => this.client.call('POST', '/api/marches', null, { kind, target: { x: target.x, y: target.y }, troops }));
  }

  private async builder(city: CityState, amounts: ReturnType<typeof resourcesNow>) {
    // Phase 11E: a required training quest is trained even from the HQ savings (not stuck in a chapter).
    const questTroops = questTrainingNeed(this.quests);
    if (questTroops > 0 && levelOf(city.buildings, 'barracks') === 0 && !city.buildings.some((b) => b.key === 'barracks')) {
      const plot = plotsOfType('barracks')[0];
      if (plot && freeBuildSlotCount(city.queues.map((q) => q.slot), city.secondQueueUnlocked) > 0) {
        const done = await this.act('build', () => this.client.call('POST', buildActionPath({ kind: 'build', key: 'barracks', plotId: plot.id }), null, {}));
        if (done) return done;
      }
    }
    if (questTroops > 0 && !city.trainingQueue) {
      const stack = chooseTraining(city, amounts, 'infantry', questTroops);
      if (stack) return this.act('train_quest', () => this.client.call('POST', '/api/city/training', null, stack));
    }
    // Training never eats the next HQ upgrade (no --boost: Food is the bottleneck).
    const spare = spendableAfterHqReserve(city, amounts);
    if (this.rng() < 0.75) return (await this.builderUpgrade(city, amounts)) ?? this.train(city, spare, 'infantry');
    return (await this.train(city, spare, 'infantry')) ?? this.builderUpgrade(city, amounts);
  }

  private async gatherer(city: CityState, amounts: ReturnType<typeof resourcesNow>, preparingMigration: boolean) {
    if (!preparingMigration && this.data) {
      // Points get taken by other players between map reads: re-read right before choosing.
      if (this.worldCycle !== this.cycleCount) await this.refreshWorld();
      const avoid = isEruptionDanger(eruptionStageNow(city, Date.now()));
      const plan = this.data ? chooseGather(this.data, city, this.bonuses, 300, { world: this.world, avoid }) : null;
      if (avoid && this.data) {
        // Would have gone into the area without the eruption: count the avoidance.
        const unsafe = chooseGather(this.data, city, this.bonuses, 300, null);
        if (unsafe && isInEruptionArea(this.world, unsafe.node.x, unsafe.node.y)) this.stats.add('skip:eruption_area');
      }
      if (plan) {
        const done = await this.march('gather', plan.node, plan.troops, plan.node.material ? 'gather_material' : 'gather');
        if (done) return done;
      }
    }
    // Below HQ 6 (the HQ step of every bot) training keeps the next HQ upgrade's cost.
    const spare = levelOf(city.buildings, 'hq') < 6 ? spendableAfterHqReserve(city, amounts) : amounts;
    if (this.rng() < 0.5) return (await this.upgrade(city, amounts, PRODUCTION_KEYS)) ?? this.train(city, spare, 'infantry');
    return (await this.train(city, spare, 'infantry')) ?? this.upgrade(city, amounts, PRODUCTION_KEYS);
  }

  private async raider(city: CityState, amounts: ReturnType<typeof resourcesNow>, preparingMigration: boolean) {
    const troops = combatTroops(city);
    const send = shareOf(troops, 0.8);
    if (!preparingMigration && this.data && troops.length > 0) {
      // After an eruption, Eruption Material comes first: hit enemy gatherers there, or gather it.
      if (eruptionStageNow(city, Date.now()) === 'aftermath') {
        if (this.worldCycle !== this.cycleCount) await this.refreshWorld();
        const held = this.data ? chooseMaterialRaid(this.data) : null;
        if (held) {
          const done = await this.march('attack', held, send, 'attack_material');
          if (done) return done;
        }
        const plan = this.data ? chooseGather(this.data, city, this.bonuses, 300, { world: this.world, avoid: false }) : null;
        if (plan?.node.material) {
          const done = await this.march('gather', plan.node, plan.troops, 'gather_material');
          if (done) return done;
        }
        // Material still hidden in the fog: one scout per alliance looks at the caldera (shared fog).
        const seen = this.data?.resourceNodes.some((n) => n.material) ?? false;
        const scouts = city.troops.filter((t) => t.unitType === 'scout' && t.count > 0);
        if (!seen && scouts.length > 0 && (this.coordinator?.once(`scout_eruption:${city.eruption.cycles[0]?.startsAt ?? ''}`) ?? true)) {
          const done = await this.march('scout', ERUPTION.center, [{ unitType: 'scout', tier: 1, count: 1 }], 'scout_eruption');
          if (done) return done;
        }
      }
      const fortress = await this.fortressStep(city, troops);
      if (fortress) return fortress;
      const scouts = city.troops.filter((t) => t.unitType === 'scout' && t.count > 0);
      const target =
        armyPower(send) >= PLAYER_RAID_MIN_POWER
          ? choosePlayerTarget(this.world, this.data, send, this.known, { peaceful: this.options.peaceful, nowMs: Date.now(), freshMs: ESTIMATE_FRESH_MS, rng: this.rng })
          : null;
      const key = target ? `${target.target.x},${target.target.y}` : '';
      if (target?.action === 'attack' && Date.now() - (this.lastRaid.get(key) ?? 0) >= PLAYER_RAID_COOLDOWN_MS) {
        const done = await this.march('attack', target.target, send, 'attack_player');
        if (done) {
          this.lastRaid.set(key, Date.now());
          return done;
        }
      } else if (target?.action === 'scout' && scouts.length > 0) {
        const done = await this.march('scout', target.target, [{ unitType: 'scout', tier: 1, count: 1 }], 'scout');
        if (done) return done;
      }
      // Phase 11B-1c: only camps whose stamina cost is covered right now.
      const stamina = staminaNow(city, Date.now());
      const camp = chooseCamp(this.data, send, 0.6, stamina);
      if (!camp && chooseCamp(this.data, send)) this.stats.add('skip:stamina');
      if (camp) {
        const done = await this.march('attack', camp, send, 'attack_camp');
        if (done) return done;
      }
    }
    if (this.rng() < 0.7) return (await this.train(city, amounts)) ?? this.upgrade(city, amounts);
    return (await this.upgrade(city, amounts)) ?? this.train(city, amounts);
  }

  // ---------- Alliance ----------

  private async chat(event: ChatEvent, values: Record<string, string>): Promise<void> {
    try {
      await this.client.call('POST', '/api/alliance/messages', null, { text: chatLine(event, values, this.rng) });
      this.stats.add('action:chat');
    } catch (err) {
      this.stats.add(`error:${err instanceof ApiFailure ? err.key : 'client'}`);
    }
  }

  /** Found (leader) or join the assigned bot alliance. */
  private async allianceStep(city: CityState, amounts: ReturnType<typeof resourcesNow>): Promise<string | null> {
    const co = this.coordinator;
    if (!co || city.alliance) {
      if (co && city.alliance) co.allianceId = city.alliance.id;
      return null;
    }
    // Look the alliance up at most every other cycle.
    if (this.cycleCount % 2 === 1 && !(this.index === co.leaderIndex)) return null;
    const found = (await this.client.call('GET', `/api/alliances?q=${encodeURIComponent(co.tag)}`, allianceSearchResponseSchema)).alliances.find((a) => a.tag === co.tag);
    if (found) return this.act('join_alliance', () => this.client.call('POST', `/api/alliances/${found.id}/join`, null, {}));
    if (this.index !== co.leaderIndex) return null;
    const check = checkCreateAlliance({ hqLevel: levelOf(city.buildings, 'hq'), resources: amounts, isMember: false, nameTaken: false, tagTaken: false });
    if (!check.ok) return null;
    const done = await this.act('found_alliance', async () => {
      await this.client.call('POST', '/api/alliances', null, { name: co.name, tag: co.tag });
      await this.client.call('PATCH', '/api/alliance', null, { joinMode: 'open' });
    });
    if (done && co.once('founded')) await this.chat('founded', { name: co.name });
    return done;
  }

  /** Fortress plan: garrison duty after a capture, otherwise attack (or scout) the target. */
  private async fortressStep(city: CityState, troops: UnitStack[]): Promise<string | null> {
    const co = this.coordinator;
    const data = this.data;
    if (!co || !city.alliance || !data || isPvpSafeZone(city.zone)) return null;
    const visibleTarget = chooseFortressTarget(data);
    if (!co.target && visibleTarget) co.target = { id: visibleTarget.id, zone: visibleTarget.zone, x: visibleTarget.x, y: visibleTarget.y };
    if (!co.target) {
      // Not seen yet: the fortress positions are static map data; scout the weakest one.
      const fort = this.world.fortresses.find((f) => f.zone === 'sumbawa_west') ?? this.world.fortresses[0];
      if (fort) co.target = { id: '', zone: fort.zone, x: fort.x, y: fort.y };
    }
    const target = co.target;
    if (!target) return null;
    const fortName = FORTRESS_NAMES[target.zone] ?? target.zone;
    const view = data.fortresses.find((f) => f.x === target.x && f.y === target.y);

    if (view?.owner?.isMine) {
      // Ours: a third of the members send garrisons (once each), then aim at the next fortress.
      const garrisoned = city.marches.some((m) => m.attack?.targetKind === 'fortress');
      if (co.isGarrisonDuty(this.index) && !garrisoned && armyPower(troops) >= FORTRESS_MIN_POWER / 3) {
        const done = await this.march('garrison', target, shareOf(troops, 0.3), 'garrison');
        if (done) await this.chat('garrison', { fortress: fortName });
        return done;
      }
      const next = chooseFortressTarget(data);
      co.target = next ? { id: next.id, zone: next.zone, x: next.x, y: next.y } : null;
      return null;
    }
    if (this.strategy !== 'raider' || armyPower(troops) < FORTRESS_MIN_POWER) return null;
    if (!view) {
      const scouts = city.troops.filter((t) => t.unitType === 'scout' && t.count > 0);
      return scouts.length > 0 ? this.march('scout', target, [{ unitType: 'scout', tier: 1, count: 1 }], 'scout_fortress') : null;
    }
    const done = await this.march('attack', target, shareOf(troops, 0.8), 'attack_fortress');
    if (done && co.once(`attack:${target.zone}:${Math.floor(Date.now() / 120_000)}`)) await this.chat('attackFortress', { fortress: fortName });
    return done;
  }

  private async announceCapture(target: TilePoint): Promise<void> {
    const co = this.coordinator;
    const fort = this.world.fortresses.find((f) => f.x === target.x && f.y === target.y);
    if (!co || !fort) return;
    if (co.once(`captured:${fort.zone}:${Math.floor(Date.now() / 60_000)}`)) await this.chat('captured', { fortress: FORTRESS_NAMES[fort.zone] ?? fort.zone });
  }

  /** Alliance tag for display. */
  static tagFor(name: string, index: number): string {
    return allianceTag(name, index);
  }

  /** Whether this bot's city is in the war zone right now. */
  get inWarZone(): boolean {
    return this.city !== null && !isPvpSafeZone(this.city.zone);
  }

  /** Healthy combat units (for the log). */
  get power(): number {
    return this.city ? armyPower(this.city.troops.filter((t) => UNITS[t.unitType].combat).map((t) => ({ unitType: t.unitType, tier: t.tier, count: t.count }))) : 0;
  }
}
