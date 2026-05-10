# DeskPet Browser Companion

一个偏中文使用场景的浏览器桌宠项目，主角是可拖拽、可喂食、会碎碎念的软萌团子兽。

这个仓库目前包含三部分：

- React + Vite 演示页
- 可复用的 `DeskPetWidget` 组件库
- 面向日常自用的浏览器接入方案，包括脚本注入、用户脚本示例和 Chromium 扩展

## Features

- 固定悬浮在网页角落，支持拖拽
- 点击互动、喂食、心情变化、成长阶段变化
- 随机气泡文案、待机眨眼、困困状态、开心反馈
- 可收起为迷你团子
- 支持名字、主题、尺寸、音效、初始气泡、是否可拖拽等配置
- 可作为 React 组件使用，也可直接挂到普通网页

## Quick Start

安装依赖：

```powershell
npm install
```

启动开发环境：

```powershell
npm run dev -- --host 0.0.0.0 --port 5188
```

默认开发地址：

```text
http://localhost:5188/
```

构建演示页：

```powershell
npm run build
```

构建组件库：

```powershell
npm run build:lib
```

## React Usage

```tsx
import "deskpet/style.css";
import { DeskPetWidget } from "deskpet";

export function Page() {
  return <DeskPetWidget />;
}
```

如果你正在本仓库里开发，也可以直接从源码入口导入：

```tsx
import { DeskPetWidget } from "./src/components";
```

## Widget Props

```ts
interface DeskPetWidgetProps {
  language?: "zh-CN";
  defaultPosition?: { x: number; y: number };
  muted?: boolean;
  name?: string;
  size?: "normal" | "compact";
  theme?: "peach" | "mint";
  initialBubble?: string;
  defaultCollapsed?: boolean;
  draggable?: boolean;
  storageKey?: string;
  zIndex?: number;
  className?: string;
  renderSprite?: (state: DeskPetSpriteRenderState) => React.ReactNode;
}
```

默认值：

- `language`: `"zh-CN"`
- `defaultPosition`: 右下角偏移 `24px`
- `muted`: `false`
- `name`: `"团团"`
- `size`: `"normal"`
- `theme`: `"peach"`
- `defaultCollapsed`: `false`
- `draggable`: `true`

## Plain HTML Embed

先构建组件库并启动静态服务：

```powershell
npm run build:lib
npx serve .
```

示例页面：

```text
http://localhost:3000/examples/embed.html
http://localhost:3000/examples/embed-auto.html
http://localhost:3000/examples/embed-playground.html
http://localhost:3000/examples/browser-use.html
```

最小接入：

```html
<link rel="stylesheet" href="./dist-lib/style.css" />
<script src="./node_modules/react/umd/react.production.min.js"></script>
<script src="./node_modules/react-dom/umd/react-dom.production.min.js"></script>
<script src="./dist-lib/deskpet.global.js"></script>
<script>
  DeskPet.mountDeskPet({ name: "团团", size: "compact" });
</script>
```

声明式自动挂载：

```html
<div
  data-deskpet
  data-deskpet-name="小团"
  data-deskpet-size="compact"
  data-deskpet-theme="mint"
  data-deskpet-message="今天也陪你写一点点。"
  data-deskpet-storage-key="deskpet-demo-position"
></div>
<script>
  DeskPet.autoMountDeskPet();
</script>
```

## Browser Self-Use Options

这个项目当前更偏“自己本机使用”，已经提供三种接入方式：

- `examples/browser-use.html`：复制控制台注入代码或书签脚本
- `examples/deskpet.user.js`：用户脚本示例
- `extension-src/`：Chromium 扩展源码

注意：

- 示例里的浏览器注入方案默认依赖本地静态服务 `http://localhost:3000`
- 也就是你需要先执行 `npm run build:lib`，再运行一个静态服务器
- 如果你改了组件源码，要重新构建组件库和相关浏览器产物

## Chromium Extension

构建扩展：

```powershell
npm run build:lib
npm run build:extension
```

然后在 Chromium 系浏览器中：

1. 打开 `chrome://extensions`
2. 开启右上角开发者模式
3. 点击“加载已解压的扩展程序”
4. 选择项目里的 `extension-dist` 目录

扩展能力：

- 自动在当前页面挂载团子
- 通过扩展弹窗修改名字、尺寸、主题、开场白、静音状态
- 保存配置到浏览器存储
- 尽量即时把配置同步到当前标签页

更多扩展说明见 [extension-src/README.md](./extension-src/README.md)。

## Library Checks

```powershell
npm run check:lib
npm run check:examples
npm run check:extension
```

## Core Types

```ts
type PetMood = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;
type PetGrowth =
  | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
  | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20;
type PetStage = "baby" | "buddy" | "senior";
type PetAnimation = "idle" | "blink" | "drag" | "eat" | "happy" | "sleepy";
type FoodType = "cookie" | "strawberry" | "fish";
type PetIdleCue = "none" | "wiggle" | "perk";
```

## Scope

当前版本仍然刻意保持轻量：

- 不接后端
- 不做 AI 对话
- 不做登录和账号体系
- 不做复杂持久化
- 默认只考虑单角色、单实例
- 当前精灵是 CSS 占位风格，后续可替换正式美术

## License

[MIT](./LICENSE)
