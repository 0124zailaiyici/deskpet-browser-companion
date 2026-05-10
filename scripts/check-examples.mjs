import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();

function readExample(fileName) {
  return readFileSync(join(root, "examples", fileName), "utf8");
}

function assertIncludes(content, expected, message) {
  if (!content.includes(expected)) {
    console.error(message);
    process.exit(1);
  }
}

const embedExample = readExample("embed.html");
const embedAutoExample = readExample("embed-auto.html");
const playgroundExample = readExample("embed-playground.html");
const browserUseExample = readExample("browser-use.html");
const userscriptInstallExample = readExample("userscript-install.html");

assertIncludes(embedExample, "mountedPet.update", "embed.html does not demonstrate update().");
assertIncludes(embedExample, "mountedPet.unmount", "embed.html does not demonstrate unmount().");
assertIncludes(embedExample, "deskpet-status", "embed.html is missing status feedback.");

assertIncludes(
  embedAutoExample,
  "DeskPet.autoMountDeskPet()",
  "embed-auto.html does not demonstrate autoMountDeskPet().",
);
assertIncludes(
  embedAutoExample,
  'data-deskpet-storage-key="deskpet-demo-position"',
  "embed-auto.html does not show declarative storage key usage.",
);
assertIncludes(
  embedAutoExample,
  'data-deskpet-message="今天也陪你写一点点。"',
  "embed-auto.html does not show declarative initial bubble usage.",
);
assertIncludes(
  embedAutoExample,
  'data-deskpet-theme="mint"',
  "embed-auto.html does not show declarative theme usage.",
);
assertIncludes(
  embedAutoExample,
  "右下角的团子可以直接拖动",
  "embed-auto.html should describe direct dragging.",
);
assertIncludes(embedAutoExample, "copy-snippet", "embed-auto.html is missing the copy button.");
assertIncludes(embedAutoExample, "</scr' + 'ipt>", "embed-auto.html snippet must avoid raw </script>.");

if (embedAutoExample.includes("'</script>'") || embedAutoExample.includes('"</script>"')) {
  console.error("embed-auto.html snippet contains an unescaped </script> string.");
  process.exit(1);
}

if (embedAutoExample.includes("<\\\\/script>")) {
  console.error("embed-auto.html snippet should display </script>, not <\\/script>.");
  process.exit(1);
}

assertIncludes(
  playgroundExample,
  "mountedPet.update",
  "embed-playground.html should prefer mountedPet.update when available.",
);
assertIncludes(
  playgroundExample,
  "data-position=\"edge-right\"",
  "embed-playground.html is missing the edge-right preset.",
);
assertIncludes(playgroundExample, "deskpet-status", "embed-playground.html is missing status feedback.");

assertIncludes(
  browserUseExample,
  "browser-loader.js",
  "browser-use.html does not point to the browser loader script.",
);
assertIncludes(
  browserUseExample,
  "DeskPetBrowser",
  "browser-use.html does not demonstrate browser-side loader usage.",
);
assertIncludes(
  browserUseExample,
  "书签脚本",
  "browser-use.html should explain the bookmarklet path.",
);
assertIncludes(
  browserUseExample,
  "书签怎么装",
  "browser-use.html should include bookmark installation guidance.",
);
assertIncludes(
  browserUseExample,
  "常见失败",
  "browser-use.html should include troubleshooting guidance.",
);
assertIncludes(
  browserUseExample,
  "工作版",
  "browser-use.html should include preset templates.",
);
assertIncludes(
  browserUseExample,
  "deskpet-browser-use-config-v1",
  "browser-use.html should persist browser-use configuration.",
);
assertIncludes(
  browserUseExample,
  "下载书签脚本 .txt",
  "browser-use.html should export bookmarklet files.",
);
assertIncludes(
  browserUseExample,
  "下载配置 .json",
  "browser-use.html should export configuration files.",
);
assertIncludes(
  browserUseExample,
  "下载专属 .user.js",
  "browser-use.html should export personalized userscripts.",
);
assertIncludes(
  browserUseExample,
  "DeskPet Personal Companion",
  "browser-use.html should generate personalized userscript content.",
);
assertIncludes(
  userscriptInstallExample,
  "deskpet.user.js",
  "userscript-install.html should reference the userscript file.",
);
assertIncludes(
  userscriptInstallExample,
  "Tampermonkey",
  "userscript-install.html should mention userscript managers.",
);
assertIncludes(
  userscriptInstallExample,
  "下载 .user.js",
  "userscript-install.html should support downloading the userscript.",
);

console.log("Example checks passed.");
