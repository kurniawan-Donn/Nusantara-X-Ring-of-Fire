import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createTestContext, type TestContext } from '../test/context';
import { MarchOutbox } from './common';
import { buildNotices } from './notify';

const MEMBERS = 20;
const at = new Date('2026-12-25T00:00:00Z');
const key = (t: { x: number; y: number }) => `${t.x},${t.y}`;
/** Seven tiles nobody else opens. */
const row = (y: number) => Array.from({ length: 7 }, (_, x) => ({ x, y }));

let ctx: TestContext;
let members: string[];
let loner: string;

beforeEach(async () => {
  ctx = await createTestContext();
  const alliance = await ctx.prisma.alliance.create({ data: { name: 'Uji', nameKey: 'uji', tag: 'UJI' } });
  const player = async (name: string) => (await ctx.prisma.player.create({ data: { username: name, usernameKey: name, passwordHash: '-' } })).id;
  members = [];
  for (let i = 0; i < MEMBERS; i++) {
    const id = await player(`member${i}`);
    await ctx.prisma.allianceMember.create({ data: { allianceId: alliance.id, playerId: id, role: i === 0 ? 'leader' : 'member' } });
    members.push(id);
  }
  loner = await player('loner');
});
afterEach(() => ctx.close());

describe('shared fog notices', () => {
  it.each([2, 16, MEMBERS])('sends every tile once to every member when %i members open fog together', async (openers) => {
    const out = new MarchOutbox();
    members.slice(0, openers).forEach((id, i) => out.reveal(id, row(i)));
    // A tile opened by two members at once is still sent once.
    out.reveal(members[0]!, [{ x: 50, y: 50 }]);
    out.reveal(members[1]!, [{ x: 50, y: 50 }]);
    const notices = await buildNotices(ctx.prisma, out, at, 1);
    const expected = [...Array.from({ length: openers }, (_, i) => row(i)).flat(), { x: 50, y: 50 }].map(key).sort();
    expect(notices).toHaveLength(MEMBERS);
    for (const n of notices) expect(n.revealed.map(key).sort()).toEqual(expected);
  });

  it('keeps a single opener and a player without alliance unchanged', async () => {
    const out = new MarchOutbox();
    out.reveal(members[3]!, row(1));
    out.reveal(loner, row(2));
    const byId = new Map((await buildNotices(ctx.prisma, out, at, 1)).map((n) => [n.playerId, n.revealed]));
    expect(byId.get(loner)).toEqual(row(2));
    for (const id of members) expect(byId.get(id)).toEqual(row(1));
  });

  it('accepts a very long list of tiles', () => {
    const out = new MarchOutbox();
    out.reveal(loner, Array.from({ length: 300_000 }, (_, i) => ({ x: i, y: 0 })));
    expect(out.of(loner).revealed).toHaveLength(300_000);
  });
});
