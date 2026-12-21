/** Thrown when the player says no in their wallet. Only the wallet can cause it, never Solana. */
export class WalletSaidNo extends Error {}

/** Turns wallet and chain errors into one plain sentence. */
export function sayError(e: unknown): string {
  const m = `${(e as Error)?.name ?? ""} ${(e as Error)?.message ?? e}`;
  if (e instanceof WalletSaidNo)
    return "Nothing was sent. If your wallet said it couldn't check the transaction, switch it to Devnet and try again.";
  if (/insufficient|debit an account|0x1\b/i.test(m)) return "Not enough test SOL. Open the wallet button at the top and tap Get test SOL.";
  if (/SeatTaken|AlreadySeated|WrongStage/i.test(m)) return "Someone got there first. Pick another table.";
  if (/expired|block height|timed? ?out|failed to fetch|aborted|429/i.test(m)) return "We couldn't reach Solana's test network. Check your internet, then try again.";
  return ((e as Error)?.message ?? "Something went wrong. Please try again.").slice(0, 140);
}
