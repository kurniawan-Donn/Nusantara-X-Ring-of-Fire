import { describe, expect, it } from 'vitest';
import { allianceTag, CliError, parseAlliances, parseArgs, parseDuration, parseMix, strategyList } from './cli';
import { chatLine, CHAT } from './messages';

describe('CLI', () => {
  it('parses the full example command', () => {
    const o = parseArgs(['--count', '20', '--mix', 'builder:6,gatherer:8,raider:6', '--alliances', '2', '--boost', '--duration', '30m', '--seed', 'x']);
    expect(o).toMatchObject({ count: 20, mix: { builder: 6, gatherer: 8, raider: 6 }, alliances: ['Bara Hitam', 'Lidah Api'], boost: true, boostRefill: false, peaceful: false, durationMs: 1_800_000, seed: 'x' });
  });

  it('boost and boost-refill are separate; peaceful; --opt=value form', () => {
    expect(parseArgs(['--boost-refill', '--peaceful', '--count=3'])).toMatchObject({ boost: false, boostRefill: true, peaceful: true, count: 3 });
    expect(parseArgs(['--credentials', 'tools/balance/data/x.local.json']).credentials).toBe('tools/balance/data/x.local.json');
    expect(parseArgs([]).credentials).toBeNull();
  });

  it('mix alone sets the count; count alone spreads the default mix; mismatch is an error', () => {
    expect(parseArgs(['--mix', 'raider:4']).count).toBe(4);
    const o = parseArgs(['--count', '10']);
    expect(o.mix.builder + o.mix.gatherer + o.mix.raider).toBe(10);
    expect(() => parseArgs(['--count', '5', '--mix', 'builder:1'])).toThrow(CliError);
    expect(() => parseArgs(['--nope'])).toThrow(CliError);
    expect(() => parseMix('wizard:3')).toThrow(CliError);
  });

  it('durations, alliance names and tags', () => {
    expect(parseDuration('90s')).toBe(90_000);
    expect(parseDuration('1h')).toBe(3_600_000);
    expect(parseDuration('15')).toBe(900_000);
    expect(parseAlliances('Garda Api,Kawah Sunyi')).toEqual(['Garda Api', 'Kawah Sunyi']);
    expect(allianceTag('Bara Hitam', 0)).toBe('BH1');
    expect(allianceTag('Lidah Api', 1)).toBe('LA2');
    expect(allianceTag('Solo', 2)).toBe('SX3');
    expect(strategyList({ builder: 1, gatherer: 2, raider: 1 })).toEqual(['builder', 'gatherer', 'gatherer', 'raider']);
  });

  it('chat lines fill placeholders and respect the 300 character limit', () => {
    const line = chatLine('captured', { fortress: 'Benteng Sumbawa Barat' }, () => 0);
    expect(line).toBe(CHAT.captured[0].replace('{fortress}', 'Benteng Sumbawa Barat'));
    expect(chatLine('founded', { name: 'x'.repeat(400) }, () => 0).length).toBeLessThanOrEqual(300);
  });
});
