import { PublicKey } from "@solana/web3.js";
import { battlesIn, type BattleView } from "./chain";

// No 0/O or 1/I, so a code can be read out loud.
const LETTERS = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const LENGTH = 5;

/** A short table code worked out from the battle's address, so nothing extra is stored anywhere. */
export function tableCode(address: string): string {
  const b = new PublicKey(address).toBytes();
  let n = ((b[0] << 24) | (b[1] << 16) | (b[2] << 8) | b[3]) >>> 0;
  let out = "";
  for (let i = 0; i < LENGTH; i++) {
    out += LETTERS[n % 32];
    n = Math.floor(n / 32);
  }
  return out;
}

export const cleanCode = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, LENGTH);
export const isCode = (s: string) => s.length === LENGTH;

/**
 * Finds the table behind a code: open tables first, then ones being played, then finished ones.
 * Null means no table has it. Throws if a list couldn't be read, so a good code is never called wrong.
 */
export async function findByCode(code: string): Promise<BattleView | null> {
  let failed: unknown;
  for (const where of ["open", "private", "live", "done"] as const) {
    try {
      const hit = (await battlesIn(where)).find((b) => tableCode(b.address) === code);
      if (hit) return hit;
    } catch (e) {
      failed = e;
    }
  }
  if (failed) throw failed;
  return null;
}
