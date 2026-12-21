import { PROGRAM_ID, explorerAccount } from "../lib/chain";

export function How() {
  return (
    <main className="page narrow prose">
      <div className="eyebrow">How it works</div>
      <h1 className="h1">A pack battle, step by step</h1>

      <h2 className="h3">In plain words</h2>
      <p>
        A pack is a list of cards with odds, like "45% chance of 0.25 SOL, 2% chance of 0.002 BTC". Two to four players pay the same entry and
        open the same pack, one card each per round. After the last round you have twenty seconds and one move: slam one of your cards and
        call its price up or down. From that moment its real price move counts a thousand times, so a 0.03% tick is a 30% swing (never below
        zero, never above three times its value). When the bell rings, every card is valued at that moment's price and the biggest hand takes
        the pot. In Crazy mode the smallest hand wins. In 2v2, teammates add their hands together.
      </p>

      <h2 className="h3">Where each step runs</h2>
      <table className="odds wide">
        <thead>
          <tr>
            <th>Step</th>
            <th>Layer</th>
            <th>Instruction</th>
          </tr>
        </thead>
        <tbody>
          <tr><td>Create a battle, take seats, add bots</td><td>Solana</td><td><code>create_battle</code>, <code>join_battle</code>, <code>add_bot</code></td></tr>
          <tr><td>Move the table into the rollup</td><td>Solana</td><td><code>delegate_battle</code></td></tr>
          <tr><td>Draw each round</td><td>Ephemeral Rollup + VRF</td><td><code>request_round</code> → <code>round_callback</code></td></tr>
          <tr><td>Open the slam window, slam a card, ring the bell</td><td>Ephemeral Rollup + Pricing Oracle</td><td><code>open_market</code>, <code>slam</code>, <code>ring_bell</code></td></tr>
          <tr><td>Reactions</td><td>Ephemeral Rollup</td><td><code>react</code></td></tr>
          <tr><td>Commit the result and leave the rollup</td><td>Rollup → Solana</td><td><code>settle</code></td></tr>
          <tr><td>Pay the winner, or refund everyone</td><td>Solana</td><td><code>payout</code>, <code>cancel_battle</code></td></tr>
        </tbody>
      </table>

      <h2 className="h3">Why you can trust a result</h2>
      <ul>
        <li>Entries sit in a vault account that is never delegated. Payout only works on Solana after the battle has been committed back, so the rollup can't move funds.</li>
        <li>The pack's odds are copied into the battle at creation. Changing a pack means publishing a new one.</li>
        <li>Each VRF request carries the round and a nonce; the callback ignores anything that doesn't match, so a late or replayed draw can't overwrite a round.</li>
        <li>Prices are read on the rollup from MagicBlock's oracle accounts. The program checks the account address, its owner, the feed id, that the price is positive and that it is under 30 seconds old.</li>
        <li>A slam starts from the oracle price at the moment you slam, is limited to one per seat, and can't be changed. Bots get theirs from the last VRF draw.</li>
        <li>The table can only be delegated to MagicBlock's own validators, and draws only come from MagicBlock's VRF queue.</li>
        <li>Every step is open to anyone and unlocks on a timer, so no server is needed: any open browser moves the table forward.</li>
        <li>If VRF or the oracle stalls for three minutes, anyone can void the battle and every entry is refunded.</li>
      </ul>

      <h2 className="h3">Code and accounts</h2>
      <p>
        Program on devnet:{" "}
        <a href={explorerAccount(PROGRAM_ID.toBase58())} target="_blank" rel="noreferrer">
          {PROGRAM_ID.toBase58()}
        </a>
      </p>
      <p>
        <a className="btn" href="#/play">
          Play a battle
        </a>
      </p>
    </main>
  );
}
