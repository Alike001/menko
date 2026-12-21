import { Suspense, lazy } from "react";
import { TopBar } from "./components/TopBar";
import { WalletDialog } from "./components/WalletDialog";
import { useBurner, useRoute } from "./lib/hooks";
import { BattlePage } from "./pages/BattlePage";
import { Landing } from "./pages/Landing";
import { Play } from "./pages/Play";
import { Practice } from "./pages/Practice";

const Docs = lazy(() => import("./pages/Docs"));

export default function App() {
  const route = useRoute();
  const burner = useBurner();
  let page;
  if (route[0] === "play") page = <Play burner={burner} />;
  else if (route[0] === "join") page = <Play burner={burner} code={route[1]} />;
  else if (route[0] === "b" && route[1]) page = <BattlePage key={route[1]} address={route[1]} replay={route[2] === "replay"} burner={burner} />;
  else if (route[0] === "practice") page = <Practice burner={burner} />;
  else if (route[0] === "docs" || route[0] === "how")
    page = (
      <Suspense fallback={<main className="page">Loading the docs…</main>}>
        <Docs slug={route[1]} />
      </Suspense>
    );
  else page = <Landing burner={burner} />;
  return (
    <>
      <TopBar burner={burner} />
      {page}
      <WalletDialog burner={burner} />
      <footer className="foot">
        <span>Menko · built on MagicBlock for Solana Blitz V11 · devnet only, test SOL has no value</span>
        <a href="#/docs">Docs</a>
      </footer>
    </>
  );
}
