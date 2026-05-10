import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const requiredFiles = [
  "dist-lib/deskpet.js",
  "dist-lib/deskpet.umd.cjs",
  "dist-lib/deskpet.global.js",
  "dist-lib/style.css",
  "dist-lib/index.d.ts",
  "dist-lib/mountDeskPet.d.ts",
  "dist-lib/components/DeskPetWidget.d.ts",
  "dist-lib/components/DeskPetSprite.d.ts",
];

const requiredGlobalExports = [
  "DeskPetWidget",
  "DeskPetSprite",
  "mountDeskPet",
  "autoMountDeskPet",
];

const missingFiles = requiredFiles.filter((file) => !existsSync(join(root, file)));

if (missingFiles.length > 0) {
  console.error("Missing library build files:");
  for (const file of missingFiles) {
    console.error(`- ${file}`);
  }
  process.exit(1);
}

const globalBundle = readFileSync(join(root, "dist-lib/deskpet.global.js"), "utf8");
const missingExports = requiredGlobalExports.filter(
  (exportName) => !globalBundle.includes(exportName),
);

if (missingExports.length > 0) {
  console.error("Missing global bundle exports:");
  for (const exportName of missingExports) {
    console.error(`- ${exportName}`);
  }
  process.exit(1);
}

if (!globalBundle.includes("desk-pet--compact")) {
  console.error("Global bundle does not include compact size support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("slice(0,6)")) {
  console.error("Global bundle does not include configurable name support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("desk-pet__name-field")) {
  console.error("Global bundle does not include editable name UI. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("Escape") || !globalBundle.includes("onKeyDown")) {
  console.error("Global bundle does not include keyboard dismissal support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("ArrowUp") || !globalBundle.includes("aria-keyshortcuts")) {
  console.error("Global bundle does not include keyboard nudge support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("Symbol(\"desk-pet-mount\")")) {
  console.error("Global bundle does not include repeated mount lifecycle protection. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("update:")) {
  console.error("Global bundle does not include mounted instance update support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("[data-deskpet]")) {
  console.error("Global bundle does not include declarative auto mount support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("bottom-right") || !globalBundle.includes("edge-right")) {
  console.error("Global bundle does not include declarative position preset support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("initialBubble")) {
  console.error("Global bundle does not include initial bubble support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("defaultCollapsed")) {
  console.error("Global bundle does not include default collapsed support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("desk-pet--theme-mint")) {
  console.error("Global bundle does not include mint theme support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("zIndex")) {
  console.error("Global bundle does not include zIndex support. Run npm run build:lib.");
  process.exit(1);
}

if (!globalBundle.includes("draggable")) {
  console.error("Global bundle does not include draggable toggle support. Run npm run build:lib.");
  process.exit(1);
}

const styleBundle = readFileSync(join(root, "dist-lib/style.css"), "utf8");

if (!styleBundle.includes("desk-pet--compact")) {
  console.error("Style bundle does not include compact size support. Run npm run build:lib.");
  process.exit(1);
}

if (!styleBundle.includes("desk-pet__name-field")) {
  console.error("Style bundle does not include editable name styles. Run npm run build:lib.");
  process.exit(1);
}

if (!styleBundle.includes("aspect-ratio:1")) {
  console.error("Style bundle does not include compact collapsed layout. Run npm run build:lib.");
  process.exit(1);
}

if (!styleBundle.includes("focus-visible")) {
  console.error("Style bundle does not include keyboard focus styles. Run npm run build:lib.");
  process.exit(1);
}

if (!styleBundle.includes("desk-pet--theme-mint")) {
  console.error("Style bundle does not include mint theme styles. Run npm run build:lib.");
  process.exit(1);
}

const declaration = readFileSync(join(root, "dist-lib/index.d.ts"), "utf8");

if (!declaration.includes("mountDeskPet") || !declaration.includes("autoMountDeskPet")) {
  console.error("Type declarations do not export mountDeskPet and autoMountDeskPet.");
  process.exit(1);
}

const mountDeclaration = readFileSync(join(root, "dist-lib/mountDeskPet.d.ts"), "utf8");

if (!mountDeclaration.includes("update:")) {
  console.error("Type declarations do not include MountedDeskPet.update. Run npm run build:lib.");
  process.exit(1);
}

if (!mountDeclaration.includes("AutoMountDeskPetOptions")) {
  console.error("Type declarations do not include AutoMountDeskPetOptions. Run npm run build:lib.");
  process.exit(1);
}

if (!mountDeclaration.includes("MountedDeskPet | null")) {
  console.error("Type declarations do not reflect single-instance auto mount return type. Run npm run build:lib.");
  process.exit(1);
}

const widgetDeclaration = readFileSync(
  join(root, "dist-lib/components/deskPetTypes.d.ts"),
  "utf8",
);

if (!widgetDeclaration.includes("DeskPetSize")) {
  console.error("Type declarations do not include DeskPetSize. Run npm run build:lib.");
  process.exit(1);
}

if (!widgetDeclaration.includes("name?: string")) {
  console.error("Type declarations do not include the name prop. Run npm run build:lib.");
  process.exit(1);
}

if (!widgetDeclaration.includes("initialBubble?: string")) {
  console.error("Type declarations do not include the initialBubble prop. Run npm run build:lib.");
  process.exit(1);
}

if (!widgetDeclaration.includes("defaultCollapsed?: boolean")) {
  console.error("Type declarations do not include the defaultCollapsed prop. Run npm run build:lib.");
  process.exit(1);
}

if (!widgetDeclaration.includes("DeskPetTheme")) {
  console.error("Type declarations do not include DeskPetTheme. Run npm run build:lib.");
  process.exit(1);
}

if (!widgetDeclaration.includes("zIndex?: number")) {
  console.error("Type declarations do not include the zIndex prop. Run npm run build:lib.");
  process.exit(1);
}

if (!widgetDeclaration.includes("draggable?: boolean")) {
  console.error("Type declarations do not include the draggable prop. Run npm run build:lib.");
  process.exit(1);
}

console.log("Library build check passed.");
