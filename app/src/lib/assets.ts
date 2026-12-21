// Mirrors ASSETS in programs/menko/src/oracle.rs (same order). Exponents come from Pyth's feed list.
export type Asset = { symbol: string; name: string; feed: string; expo: number; ink: string };

export const ASSETS: Asset[] = [
  { symbol: "SOL", name: "Solana", feed: "ENYwebBThHzmzwPLAQvCucUTsjyfBSZdD9ViXksS4jPu", expo: 8, ink: "#6b4fd8" },
  { symbol: "BTC", name: "Bitcoin", feed: "71wtTRDY8Gxgw56bXFt2oc6qeAbTxzStdNiC425Z51sr", expo: 8, ink: "#e0801f" },
  { symbol: "ETH", name: "Ether", feed: "5vaYr1hpv8yrSpu8w3K95x22byYxUJCCNCSYJtqVWPvG", expo: 8, ink: "#4a5fa8" },
  { symbol: "JUP", name: "Jupiter", feed: "G2kZYbT2e2qig54RH8FY6G5ihq1QsxTZsNVuAZMV7AW2", expo: 8, ink: "#2f8f6b" },
  { symbol: "BONK", name: "Bonk", feed: "4WWpu2fva3uZjmZS95fezYFfoydmYi3PU7ApnqG9cYss", expo: 10, ink: "#d9822b" },
  { symbol: "WIF", name: "dogwifhat", feed: "Cy6KSY9DCcJ5HiKL3H4ir6XiSC1PczCCJj7LEe9Y8A7x", expo: 8, ink: "#b0613a" },
  { symbol: "PENGU", name: "Pudgy Penguins", feed: "4guYu7di8tSfFgt7hWntxr2v4ZJLf6yp4X8Dq7ECEbqW", expo: 8, ink: "#3b7fc4" },
  { symbol: "HYPE", name: "Hyperliquid", feed: "CxEkVoCUwSAprvAhdWRPH63JeioQVNDtyZYEMRXuLu6x", expo: 8, ink: "#1f8a7a" },
  { symbol: "TRUMP", name: "Official Trump", feed: "C2UFtZHYkcNR6a1Z7chMd82UwYDZZN2SNVhSFoiksCKZ", expo: 8, ink: "#b8862b" },
  { symbol: "JTO", name: "Jito", feed: "G27CrnbG37qfRH15eaXbPtNQ48VagMttoJQBarpRK5nc", expo: 8, ink: "#5a8f3a" },
  { symbol: "RAY", name: "Raydium", feed: "uXugBZDXUvFnBYF5Yizrf8TqfxsgnKBXWEEDZRC3ZtY", expo: 8, ink: "#7a4fb0" },
  { symbol: "PYTH", name: "Pyth", feed: "8s2NFDX4KSoFPndkajFmWAjGhG7hhH1qnkLu4EMZqzHF", expo: 8, ink: "#7d5fc2" },
  { symbol: "POPCAT", name: "Popcat", feed: "AuiyyRtjbTfrnoALr48n8yzXTNYN96Q2Rrh9bBirLHdc", expo: 8, ink: "#c4573b" },
];

export const RARITY = ["Common", "Rare", "Epic", "Legendary"] as const;

export const HOUSE_PACKS = [
  { address: "9YSsgyyDf7P9Ls3qRtfeEp46ocQ7bPZG7MSLA3JTUsqg", blurb: "A bit of everything. Steady." },
  { address: "7bpdhz4dfXvf51tGZoxvMtRDrGKWJQ27Lb2jtqKY9De2", blurb: "Wild swings. The bell decides." },
  { address: "FbfdqaHsyE94KpjzT2G243w1TiYwNiyfZqPB7FDbmkR4", blurb: "Big names. One card can win it." },
];

/** Price (scaled by 10^expo) → USD number. */
export const toUsd = (asset: number, raw: number) => raw / 10 ** ASSETS[asset].expo;

/** USD value of a card: qty in nano-units × price. */
export const cardUsd = (asset: number, qtyNano: number, raw: number) => (qtyNano / 1e9) * toUsd(asset, raw);

/** Mirrors SLAM_BOOST and SLAM_MAX_MULT in the program. */
export const SLAM_BOOST = 1000;
export const SLAM_MAX = 3;

/** How many times its normal value a slammed card is worth right now. */
export function slamFactor(dir: number, start: number, now: number): number {
  if (!dir || !start || !now) return 1;
  const move = ((now - start) / start) * (dir === 1 ? 1 : -1);
  return Math.min(SLAM_MAX, Math.max(0, 1 + move * SLAM_BOOST));
}

export function fmtQty(qtyNano: number): string {
  const q = qtyNano / 1e9;
  if (q >= 1_000_000) return `${+(q / 1_000_000).toFixed(2)}M`;
  if (q >= 1_000) return `${+(q / 1_000).toFixed(2)}K`;
  if (q >= 1) return `${+q.toFixed(2)}`;
  return `${+q.toPrecision(2)}`;
}

export function fmtUsd(v: number): string {
  if (v >= 1000) return `$${v.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
  if (v >= 1) return `$${v.toFixed(2)}`;
  return `$${v.toPrecision(3)}`;
}
