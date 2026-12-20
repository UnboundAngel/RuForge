import { createHash } from "crypto";
import fs from "fs";
import path from "path";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

// Names the shell cache after the build so a new build always swaps the shell and never mixes old and new assets.
function stampServiceWorker(): Plugin {
  let outDir = "";
  return {
    name: "stamp-service-worker",
    apply: "build",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    closeBundle() {
      const swPath = path.join(outDir, "sw.js");
      if (!fs.existsSync(swPath)) return;
      const hash = createHash("sha256");
      for (const name of ["index.html", ...fs.readdirSync(path.join(outDir, "assets")).sort()]) {
        const file = name === "index.html" ? path.join(outDir, name) : path.join(outDir, "assets", name);
        hash.update(name).update(fs.readFileSync(file));
      }
      const shellLine = /const SHELL = "rf-shell-[^"]*";/;
      const source = fs.readFileSync(swPath, "utf8");
      if (!shellLine.test(source)) throw new Error('stamp-service-worker: no `const SHELL = "rf-shell-...";` line in sw.js, the shell cache would never change between builds');
      fs.writeFileSync(swPath, source.replace(shellLine, `const SHELL = "rf-shell-${hash.digest("hex").slice(0, 10)}";`));
    },
  };
}

// Vendor chunks are static imports (never dynamic) so index.html lists them all and the service worker precaches them.
// Their URLs are content hashed, so an app-only update leaves them cached on the phone.
function vendorChunk(id: string): string | undefined {
  if (!id.includes("node_modules")) return undefined;
  if (/node_modules[\\/](react|react-dom|scheduler)[\\/]/.test(id)) return "react";
  if (/node_modules[\\/](motion|motion-dom|motion-utils|framer-motion)[\\/]/.test(id)) return "motion";
  if (/node_modules[\\/]lucide-react[\\/]/.test(id)) return "icons";
  if (/node_modules[\\/]@tanstack[\\/]/.test(id)) return "tanstack";
  return "vendor";
}

export default defineConfig({
  root: path.resolve(__dirname, "src-tauri/companion-web-src"),
  plugins: [react(), stampServiceWorker()],
  build: {
    outDir: path.resolve(__dirname, "src-tauri/companion-web"),
    emptyOutDir: true,
    rollupOptions: { output: { manualChunks: vendorChunk } },
  },
  base: "/",
});
