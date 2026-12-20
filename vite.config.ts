import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { configDefaults } from "vitest/config";

// @ts-expect-error process is a nodejs global
const host = process.env.TAURI_DEV_HOST;

// RUFORGE_PUBLIC_BUILD=1 forces the stub even when src/games exists (installer builds).
// @ts-expect-error process is a nodejs global
const publicBuild = process.env.RUFORGE_PUBLIC_BUILD === "1";

const gamesEntry = !publicBuild && fs.existsSync(path.resolve(__dirname, "src/games/index.ts"))
  ? path.resolve(__dirname, "src/games/index.ts")
  : path.resolve(__dirname, "src/games-stub/index.ts");

function gitRevision(): string {
  try {
    return execFileSync("git", ["rev-parse", "--short", "HEAD"], { stdio: ["ignore", "pipe", "ignore"] }).toString().trim() || "unknown";
  } catch {
    return "unknown";
  }
}

export default defineConfig(async () => ({
  plugins: [react(), tailwindcss()],
  define: {
    __RF_REVISION__: JSON.stringify(gitRevision()),
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@games": gamesEntry,
    },
    // System Center renders the website's changelog components, which would otherwise pull website/node_modules/react and lucide as second copies.
    dedupe: ["react", "react-dom", "lucide-react"],
  },
  clearScreen: false,
  build: {
    // The app loads its bundle from local disk, so Vite's 500 kB network budget does not apply; the limit sits just above the main chunk (3.2 MB) so real growth still warns.
    chunkSizeWarningLimit: 3500,
    rollupOptions: {
      onwarn(warning, defaultHandler) {
        // These dynamic imports are deliberate: they break import cycles with the store graph, or keep the store (reads localStorage at import) out of node tests. Making them static would not move code anyway.
        if (
          warning.message.includes("dynamic import will not move module into another chunk") &&
          /ruforgeStore\.ts|pausedQueueNotice\.ts|downloadedAlbums\.ts|playlistWatchSync\.ts/.test(warning.message)
        ) return;
        defaultHandler(warning);
      },
    },
  },
  server: {
    port: 1430,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: "ws", host, port: 1431 } : undefined,
    watch: {
      ignored: [
        "**/src-tauri/**",
        "**/website/**",
        "**/*.md",
        "**/*.txt",
        "**/*.jsonl",
        // Release note drafts stay watched so the Debugging draft preview shows edits on reload.
        (p: string) => {
          const rel = p.replace(/\\/g, "/").split("/docs/")[1];
          if (rel === undefined) return false;
          return !/^(agents|agents\/release|agents\/release\/notes-[^/]+\.json)$/.test(rel);
        },
        "**/scripts/**",
        "**/.claude/**",
        "**/.screenshots/**",
      ],
    },
    headers: { "Cache-Control": "no-store" },
  },
  test: {
    environment: "node",
    // Agent worktrees under .claude hold stale copies of the suite.
    exclude: [...configDefaults.exclude, "**/.claude/**"],
  },
}));
