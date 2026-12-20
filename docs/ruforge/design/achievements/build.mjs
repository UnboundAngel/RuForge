// Bundles src/ into one achievement-cards.html: scripts and fonts inlined so the file opens on its own.
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, "src");
let out = readFileSync(resolve(src, "index.html"), "utf8");

const swap = (from, to) => {
  if (!out.includes(from)) throw new Error(`missing: ${from}`);
  out = out.split(from).join(to);
};

for (const name of ["art.js", "page.js"]) {
  swap(`<script src="${name}"></script>`, `<script>\n${readFileSync(resolve(src, name), "utf8")}\n</script>`);
}
for (const m of [...out.matchAll(/url\("([^"]+\.woff2)"\)/g)]) {
  swap(m[0], `url("data:font/woff2;base64,${readFileSync(resolve(src, m[1])).toString("base64")}")`);
}

const dest = resolve(here, "achievement-cards.html");
writeFileSync(dest, out);
console.log(dest, Buffer.byteLength(out), "bytes");
