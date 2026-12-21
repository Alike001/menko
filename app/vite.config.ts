import mdx from "@mdx-js/rollup";
import react from "@vitejs/plugin-react";
import rehypeSlug from "rehype-slug";
import remarkGfm from "remark-gfm";
import { defineConfig, type Plugin } from "vite";

/** Serves /api/fund in `vite dev` with the same handler the deployed function uses. */
function devFaucet(): Plugin {
  return {
    name: "menko-dev-faucet",
    configureServer(server) {
      server.middlewares.use("/api/fund", async (req, res) => {
        let body = "";
        req.on("data", (c) => (body += c));
        req.on("end", async () => {
          try {
            const { fund } = await server.ssrLoadModule("/server/fund.ts");
            const r = await fund(JSON.parse(body || "{}").address);
            res.statusCode = r.status;
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify(r.body));
          } catch (e) {
            res.statusCode = 500;
            res.end(JSON.stringify({ error: (e as Error).message }));
          }
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [
    { enforce: "pre", ...mdx({ remarkPlugins: [remarkGfm], rehypePlugins: [rehypeSlug], providerImportSource: "@mdx-js/react" }) },
    react({ include: /\.(mdx|tsx|ts)$/ }),
    devFaucet(),
  ],
  define: { global: "globalThis" },
  resolve: { alias: { buffer: "buffer/" } },
});
