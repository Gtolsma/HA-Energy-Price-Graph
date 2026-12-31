// Bundles frontend/src into the one file that the integration serves.
// Run with `npm run build`; `npm test` does this first.
import { fileURLToPath } from "node:url";

import { build } from "esbuild";

await build({
  absWorkingDir: fileURLToPath(new URL("..", import.meta.url)),
  entryPoints: ["frontend/src/index.js"],
  outfile: "custom_components/energy_price_graph/frontend/energy-price-graph.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  charset: "utf8",
  banner: {
    js:
      "// Energy Price Graph – frontend module\n" +
      "// Built from frontend/src with `npm run build`: change the files there, not this one.\n" +
      "// Source: https://github.com/Gtolsma/HA-Energy-Price-Graph",
  },
});
