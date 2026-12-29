// Where Imposter gets its written hints. Only the server deals them, and the engine is on every phone in the room, so the
// server loads the bank by importing hints.ts, which registers it here.
let bank: Record<string, string[]> | null = null;
export function setHintBank(b: Record<string, string[]>): void {
  bank = b;
}
/** The hints written for a thing. Throws if the bank wasn't loaded, so a missing import can't pass as a thing with none. */
export function writtenHints(id: string): string[] {
  if (!bank) throw new Error("Imposter hints not loaded: import imposter/hints where the game is dealt");
  return bank[id] ?? [];
}
