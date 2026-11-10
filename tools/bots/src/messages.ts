/**
 * Short alliance chat lines bots post at key moments (≤ 300 characters, at most one per event).
 * Bots speak Indonesian, like the default UI language.
 */
export const CHAT = {
  founded: ['Aliansi {name} berdiri! Kumpul di Sumbawa.', 'Selamat datang di {name}. Kita rebut benteng bersama.'],
  attackFortress: ['Menyerang {fortress} sekarang. Ikut kirim pasukan!', 'Serangan ke {fortress} berangkat.'],
  captured: ['{fortress} sudah milik kita!', 'Benteng direbut: {fortress}. Kirim garnisun!'],
  garrison: ['Garnisun berangkat ke {fortress}.', 'Saya jaga {fortress}.'],
} as const;

export type ChatEvent = keyof typeof CHAT;

/** Picks a line and fills {placeholders}. */
export function chatLine(event: ChatEvent, values: Record<string, string>, rng: () => number): string {
  const lines = CHAT[event];
  const line = lines[Math.floor(rng() * lines.length)] ?? lines[0];
  return line.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '').slice(0, 300);
}

/** Fortress names used in bot chat lines. */
export const FORTRESS_NAMES: Record<string, string> = {
  sumbawa_west: 'Benteng Sumbawa Barat',
  sumbawa_east: 'Benteng Sumbawa Timur',
  tambora: 'Benteng Kaldera Tambora',
};
