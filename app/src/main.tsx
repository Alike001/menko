import "./polyfills";
import { WalletProvider } from "@solana/wallet-adapter-react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./landing.css";
import App from "./App";

// Wallets announce themselves through Wallet Standard (Phantom, Solflare, Backpack, …), so the list starts empty.
const WALLETS: never[] = [];

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <WalletProvider wallets={WALLETS} autoConnect onError={(e) => console.warn("wallet", e.name)}>
      <App />
    </WalletProvider>
  </StrictMode>,
);
