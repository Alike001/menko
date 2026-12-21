import { TopBar } from "./components/TopBar";
import { useBurner, useRoute } from "./lib/hooks";
import { BattlePage } from "./pages/BattlePage";
import { How } from "./pages/How";
import { Landing } from "./pages/Landing";
import { Play } from "./pages/Play";
import { Practice } from "./pages/Practice";

export default function App() {
  const route = useRoute();
  const burner = useBurner();
  let page;
  if (route[0] === "play") page = <Play burner={burner} />;
  else if (route[0] === "b" && route[1]) page = <BattlePage key={route[1]} address={route[1]} burner={burner} />;
  else if (route[0] === "practice") page = <Practice burner={burner} />;
  else if (route[0] === "how") page = <How />;
  else page = <Landing burner={burner} />;
  return (
    <>
      <TopBar burner={burner} />
      {page}
      <footer className="foot">
        <span>Menko · built on MagicBlock for Solana Blitz V11 · devnet only, test SOL has no value</span>
        <a href="#/how">How it works</a>
      </footer>
    </>
  );
}
