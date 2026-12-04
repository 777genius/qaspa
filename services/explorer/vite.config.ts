import { reactRouter } from "@react-router/dev/vite";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "vite";
import svgr from "vite-plugin-svgr";
import tsconfigPaths from "vite-tsconfig-paths";

export default defineConfig({
  plugins: [
    tailwindcss(),
    reactRouter(),
    tsconfigPaths(),
    svgr({
      include: "**/*.svg",
      svgrOptions: {
        /* svgr options? */
      },
    }),
  ],
  optimizeDeps: {
    include: [
      "@noble/curves",
      "@noble/curves/secp256k1.js",
      "@noble/hashes",
      "@noble/hashes/blake2.js",
      "@noble/hashes/utils.js",
    ],
  },
  ssr: {
    noExternal: ["@noble/curves", "@noble/hashes"],
  },
});
