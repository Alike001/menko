import { useState } from "react";
import type { Burner } from "../lib/hooks";
import { sound } from "../lib/sound";
import { openWallet } from "./WalletDialog";

export function Logo() {
  return (
    <a href="#/" className="logo" aria-label="Menko home">
      <span className="logo-stamp">M</span>
      <span className="logo-word">Menko</span>
      <span className="logo-kana" aria-hidden>
        めんこ
      </span>
    </a>
  );
}

export function TopBar({ burner }: { burner: Burner }) {
  const [on, setOn] = useState(sound.isOn);
  return (
    <header className="topbar">
      <Logo />
      <nav className="nav">
        <a href="#/play">Play</a>
        <a href="#/docs">Docs</a>
        <button className="mute" onClick={() => setOn(sound.toggle())} aria-label={on ? "Turn sound off" : "Turn sound on"} title={on ? "Sound on" : "Sound off"}>
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
            {on ? <path d="M15.5 9a4.5 4.5 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
          </svg>
        </button>
        <button className={`chip ${burner.kind}`} onClick={openWallet} title="Who you're playing as">
          {burner.walletIcon ? <img src={burner.walletIcon} alt="" width={18} height={18} /> : <span className="dot" />}
          {burner.kind === "wallet" ? (
            <>
              {burner.address.slice(0, 4)}…{burner.address.slice(-4)} <b>{burner.sol === null ? "" : `${burner.sol.toFixed(2)} SOL`}</b>
            </>
          ) : (
            <span>Connect wallet</span>
          )}
        </button>
      </nav>
    </header>
  );
}
