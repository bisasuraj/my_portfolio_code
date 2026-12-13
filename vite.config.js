import { defineConfig } from "vite";

export default defineConfig(({ command }) => ({
  base: "/my_portfolio_code/",
  build: {
    sourcemap: true,
  },
  // Strip console.log from the production build (console.error/warn are kept)
  esbuild: command === "build" ? { pure: ["console.log"] } : {},
}));
