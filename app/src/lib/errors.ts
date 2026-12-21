/** Turns wallet and chain errors into one plain sentence. */
export function sayError(e: unknown): string {
  const m = `${(e as Error)?.name ?? ""} ${(e as Error)?.message ?? e}`;
  if (/reject|denied|cancell?ed|declined/i.test(m)) return "You cancelled it in your wallet. Nothing was sent.";
  if (/insufficient|debit an account|0x1\b/i.test(m)) return "Not enough test SOL. Open the wallet button at the top and tap Get test SOL.";
  if (/SeatTaken|AlreadySeated|WrongStage/i.test(m)) return "Someone got there first. Pick another table.";
  if (/expired|block height|timed? ?out|failed to fetch|429/i.test(m)) return "Devnet is slow right now. Please try again.";
  return ((e as Error)?.message ?? "Something went wrong. Please try again.").slice(0, 140);
}
