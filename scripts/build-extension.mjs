import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const root = process.cwd();
const outDir = join(root, "extension-dist");
const requiredFiles = [
  "dist-lib/deskpet.global.js",
  "dist-lib/style.css",
  "node_modules/react/umd/react.production.min.js",
  "node_modules/react-dom/umd/react-dom.production.min.js",
  "extension-src/manifest.json",
  "extension-src/content.js",
  "extension-src/background.js",
  "extension-src/popup.html",
  "extension-src/popup.js",
  "extension-src/page/deskpet-memory-bridge.js",
  "extension-src/page/deskpet-extension-main.js",
];

for (const file of requiredFiles) {
  if (!existsSync(join(root, file))) {
    console.error(`Missing required file: ${file}`);
    process.exit(1);
  }
}

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
mkdirSync(join(outDir, "page"), { recursive: true });

const copies = [
  ["extension-src/manifest.json", "manifest.json"],
  ["extension-src/content.js", "content.js"],
  ["extension-src/background.js", "background.js"],
  ["extension-src/popup.html", "popup.html"],
  ["extension-src/popup.js", "popup.js"],
  ["extension-src/page/deskpet-memory-bridge.js", "page/deskpet-memory-bridge.js"],
  ["extension-src/page/deskpet-extension-main.js", "page/deskpet-extension-main.js"],
  ["dist-lib/deskpet.global.js", "deskpet.global.js"],
  ["dist-lib/style.css", "style.css"],
  ["node_modules/react/umd/react.production.min.js", "react.production.min.js"],
  ["node_modules/react-dom/umd/react-dom.production.min.js", "react-dom.production.min.js"],
];

for (const [from, to] of copies) {
  const targetPath = join(outDir, to);
  mkdirSync(dirname(targetPath), { recursive: true });
  cpSync(join(root, from), targetPath);
}

const readme = `DeskPet Extension Build

Load this folder as an unpacked extension in a Chromium browser.

1. Open chrome://extensions
2. Enable Developer mode
3. Click "Load unpacked"
4. Select this folder: ${outDir}

The popup lets you edit the DeskPet name, size, theme, mute state, and opening line.
The in-page pet now also supports page notes, site notes, reminders, and browser notifications.
`;

writeFileSync(join(outDir, "README.txt"), readme, "utf8");

const manifest = JSON.parse(readFileSync(join(outDir, "manifest.json"), "utf8"));
if (manifest.manifest_version !== 3) {
  console.error("Extension manifest is not MV3.");
  process.exit(1);
}

console.log(`Extension build ready at: ${outDir}`);
