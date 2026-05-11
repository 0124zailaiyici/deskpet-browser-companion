import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const requiredFiles = [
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
    console.error(`Missing extension source file: ${file}`);
    process.exit(1);
  }
}

const manifest = readFileSync(join(root, "extension-src/manifest.json"), "utf8");
const contentScript = readFileSync(join(root, "extension-src/content.js"), "utf8");
const backgroundScript = readFileSync(join(root, "extension-src/background.js"), "utf8");
const popupHtml = readFileSync(join(root, "extension-src/popup.html"), "utf8");
const popupJs = readFileSync(join(root, "extension-src/popup.js"), "utf8");
const memoryBridgeScript = readFileSync(
  join(root, "extension-src/page/deskpet-memory-bridge.js"),
  "utf8",
);
const pageScript = readFileSync(join(root, "extension-src/page/deskpet-extension-main.js"), "utf8");

function assertIncludes(content, expected, message) {
  if (!content.includes(expected)) {
    console.error(message);
    process.exit(1);
  }
}

assertIncludes(manifest, '"manifest_version": 3', "Extension manifest must be MV3.");
assertIncludes(manifest, '"content_scripts"', "Extension manifest must declare content scripts.");
assertIncludes(manifest, '"default_popup": "popup.html"', "Extension popup is missing.");
assertIncludes(manifest, '"background"', "Extension manifest must declare a background worker.");
assertIncludes(contentScript, "deskpet-extension-apply", "Content script must handle popup updates.");
assertIncludes(contentScript, "react.production.min.js", "Content script must inject React.");
assertIncludes(contentScript, "deskpet.global.js", "Content script must inject the DeskPet bundle.");
assertIncludes(contentScript, "deskpet-memory-get-state", "Content script must fetch memory state.");
assertIncludes(backgroundScript, "deskpet-memory-save", "Background worker must handle memory saves.");
assertIncludes(backgroundScript, "chrome.notifications.create", "Background worker must send notifications.");
assertIncludes(popupHtml, "保存并应用", "Popup UI should expose save/apply.");
assertIncludes(popupJs, "chrome.storage.sync", "Popup should persist extension config.");
assertIncludes(memoryBridgeScript, "__DESKPET_EXTENSION_BRIDGE__", "Page memory bridge must expose the bridge.");
assertIncludes(pageScript, "DeskPetExtension", "Page script must expose DeskPetExtension.");
assertIncludes(pageScript, "mountDeskPet", "Page script must mount the DeskPet widget.");

console.log("Extension source checks passed.");
