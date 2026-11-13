/**
 * "Show names" in the city toolbar (Phase 11A-3 fix): all plot names on or off, remembered per
 * player in this browser (localStorage, so two accounts on one computer keep their own choice).
 * Off by default: plots show only their badge, and a name only while hovered or selected.
 */
export const showNamesKey = (playerId: string) => `nx.city.showNames.${playerId}`;

/** Stored value → setting (anything but "1" is off). */
export const parseShowNames = (stored: string | null): boolean => stored === '1';

export function readShowNames(storage: Pick<Storage, 'getItem'> | null, playerId: string | null): boolean {
  if (!storage || !playerId) return false;
  try {
    return parseShowNames(storage.getItem(showNamesKey(playerId)));
  } catch {
    return false;
  }
}

export function writeShowNames(storage: Pick<Storage, 'setItem'> | null, playerId: string | null, on: boolean): void {
  if (!storage || !playerId) return;
  try {
    storage.setItem(showNamesKey(playerId), on ? '1' : '0');
  } catch {
    // Storage unavailable: the choice lasts for this session only.
  }
}
