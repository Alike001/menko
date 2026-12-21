import { MDXProvider } from "@mdx-js/react";
import type { MDXComponents } from "mdx/types.js";
import { useEffect, useRef, useState } from "react";
import Architecture from "../docs/architecture.mdx";
import Fairness from "../docs/fairness.mdx";
import Rules from "../docs/rules.mdx";
import Slam from "../docs/slam.mdx";
import Start from "../docs/start.mdx";
import Try from "../docs/try.mdx";
import Wallets from "../docs/wallets.mdx";

const PAGES = [
  { slug: "start", title: "Start here", Body: Start },
  { slug: "try", title: "Try every feature", Body: Try },
  { slug: "rules", title: "Rules", Body: Rules },
  { slug: "slam", title: "The slam", Body: Slam },
  { slug: "wallets", title: "Guest or wallet", Body: Wallets },
  { slug: "fairness", title: "Check it yourself", Body: Fairness },
  { slug: "architecture", title: "How it's built", Body: Architecture },
];

const parts: MDXComponents = {
  a: ({ href = "", ...p }) => <a href={href} {...(href.startsWith("http") ? { target: "_blank", rel: "noreferrer" } : {})} {...p} />,
  table: (p) => (
    <div className="scroll">
      <table {...p} />
    </div>
  ),
};

export default function Docs({ slug }: { slug?: string }) {
  const at = Math.max(0, PAGES.findIndex((p) => p.slug === slug));
  const { Body, title } = PAGES[at];
  const body = useRef<HTMLElement>(null);
  const [toc, setToc] = useState<{ id: string; text: string }[]>([]);
  useEffect(() => {
    document.title = `${title} · Menko docs`;
    setToc([...(body.current?.querySelectorAll("h2") ?? [])].map((h) => ({ id: h.id, text: h.textContent ?? "" })));
    return () => {
      document.title = "Menko · pack battles on live prices";
    };
  }, [title]);
  const prev = PAGES[at - 1];
  const next = PAGES[at + 1];
  return (
    <main className="docs">
      <nav className="docs-nav" aria-label="Docs">
        {PAGES.map((p, i) => (
          <a key={p.slug} href={`#/docs/${p.slug}`} aria-current={i === at ? "page" : undefined}>
            {p.title}
          </a>
        ))}
      </nav>
      <article className="docs-body" ref={body}>
        <MDXProvider components={parts}>
          <Body />
        </MDXProvider>
        <footer className="docs-next">
          {prev ? <a href={`#/docs/${prev.slug}`}>← {prev.title}</a> : <span />}
          {next ? <a href={`#/docs/${next.slug}`}>{next.title} →</a> : <a href="#/play">Play a battle →</a>}
        </footer>
      </article>
      <aside className="docs-toc" aria-label="On this page">
        {toc.map((t) => (
          <button key={t.id} onClick={() => document.getElementById(t.id)?.scrollIntoView({ behavior: "smooth" })}>
            {t.text}
          </button>
        ))}
      </aside>
    </main>
  );
}
