import { useState } from "react";
import { explorerAccount } from "../lib/chain";
import { sound } from "../lib/sound";
import type { Burner } from "../lib/hooks";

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
  const short = `${burner.address.slice(0, 4)}…${burner.address.slice(-4)}`;
  return (
    <header className="topbar">
      <Logo />
      <nav className="nav">
        <a href="#/play">Play</a>
        <a href="#/how">How it works</a>
        <button className="mute" onClick={() => setOn(sound.toggle())} aria-label={on ? "Turn sound off" : "Turn sound on"}>
          {on ? "Sound on" : "Sound off"}
        </button>
        <a
          className="chip"
          href={explorerAccount(burner.address)}
          target="_blank"
          rel="noreferrer"
          title="Your burner wallet: a devnet key kept in this browser"
        >
          <span className="dot" />
          {short}
          <b>{burner.sol === null ? "…" : `${burner.sol.toFixed(3)} SOL`}</b>
        </a>
      </nav>
    </header>
  );
}
