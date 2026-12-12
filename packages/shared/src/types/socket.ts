import type { CityUpdatedEvent } from './city';
import type { AllianceChangedEvent, AllianceMessage } from './alliance';
import type { IncomingAttackEvent, WorldFogEvent } from './march';
import type { EruptionChangedEvent } from './eruption';
import type { InventoryChangedEvent } from './items';
import type { QuestsChangedEvent } from './quests';

/** Events the server pushes to clients. */
export interface ServerToClientEvents {
  pong: (payload: PongPayload) => void;
  /** City changed outside a request of this client (e.g. an upgrade finished). */
  'city:updated': (payload: CityUpdatedEvent) => void;
  /** Tiles just revealed for this player (marches moving, scouting). */
  'world:fog': (payload: WorldFogEvent) => void;
  /** Enemy attacks now heading for this player's city (sent when one is launched or recalled). */
  'attack:incoming': (payload: IncomingAttackEvent) => void;
  /** New alliance chat message (sent to the alliance room). */
  'alliance:message': (payload: AllianceMessage) => void;
  /** Membership, requests or settings changed: refetch alliance data and the map. */
  'alliance:changed': (payload: AllianceChangedEvent) => void;
  /** Ring of Fire's Wrath stage changed (sent to everyone). */
  'eruption:changed': (payload: EruptionChangedEvent) => void;
  /** Items added or used (Phase 11B-1): refresh the inventory and its badge. */
  'inventory:changed': (payload: InventoryChangedEvent) => void;
  /** Quests/chapters became done or claimable (Phase 11E): refetch GET /api/quests. */
  'quests:changed': (payload: QuestsChangedEvent) => void;
}

/** Events (intents) clients send to the server. */
export interface ClientToServerEvents {
  ping: () => void;
}

export interface PongPayload {
  /** Server clock in epoch milliseconds. */
  serverTime: number;
}
