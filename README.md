# DeskPet Browser Companion

一个偏中文使用场景的浏览器桌宠项目：团子会待在网页角落，能拖拽、喂食、收起、冒泡，也能作为浏览器扩展里的轻量“网页记忆助手”使用。

这个仓库目前包含三部分：

- React + Vite 演示页
- 可复用的 `DeskPetWidget` 组件库
- 面向 Chromium 浏览器的自用扩展方案

## 功能概览

### 桌宠交互

- 固定悬浮在页面角落，支持拖拽与收起
- 点击反馈、喂食、心情变化、成长阶段变化
- 随机气泡文案、待机眨眼、困倦状态、轻音效
- 支持 `normal` / `compact` 两种尺寸与多种主题配置

### 记忆助手

- 页面备注：按完整 URL 保存
- 站点备注：按 `location.host` 保存
- 提醒：支持单次、每日、每周
- 命中当前页面时，优先展示页面级提醒，再展示站点级提醒
- 提醒可通过团子气泡提示，并在权限允许时触发浏览器通知

## 快速开始

安装依赖：

```powershell
npm install
```

启动演示页：

```powershell
npm run dev -- --host 0.0.0.0 --port 5188
```

默认访问地址：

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

构建浏览器扩展：

```powershell
npm run build:extension
```

## React 中使用

```tsx
import "deskpet/style.css";
import { DeskPetWidget } from "deskpet";

export function Page() {
  return <DeskPetWidget />;
}
```

如果你是在本仓库里联调，也可以直接从源码入口导入：

```tsx
import { DeskPetWidget } from "./src/components";
```

组件保留了通用嵌入能力，常用 props 包括：

- `name`
- `size`
- `theme`
- `muted`
- `defaultCollapsed`
- `draggable`
- `storageKey`
- `zIndex`

完整类型定义见 [src/components/deskPetTypes.ts](./src/components/deskPetTypes.ts)。

## 纯网页嵌入

先构建组件库，再启动一个静态服务：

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

最小挂载方式：

```html
<link rel="stylesheet" href="./dist-lib/style.css" />
<script src="./node_modules/react/umd/react.production.min.js"></script>
<script src="./node_modules/react-dom/umd/react-dom.production.min.js"></script>
<script src="./dist-lib/deskpet.global.js"></script>
<script>
  DeskPet.mountDeskPet({ name: "团团", size: "compact" });
</script>
```

如果你想改成自己的静态服务地址，需要同步调整 `examples/` 里的加载地址。

## Chromium 扩展使用

先构建组件库和扩展产物：

```powershell
npm run build:lib
npm run build:extension
```

然后在 Chromium 浏览器中：

1. 打开 `chrome://extensions`
2. 开启右上角“开发者模式”
3. 点击“加载已解压的扩展程序”
4. 选择仓库中的 `extension-dist` 目录

扩展支持：

- 自动把团子注入当前网页
- 通过弹窗调整名字、尺寸、主题、静音和注入规则
- 保存页面备注、站点备注与提醒
- 在当前页实时同步记忆状态
- 导出与导入记忆数据

扩展侧详细说明见 [extension-src/README.md](./extension-src/README.md)。

## 数据与隐私

这个项目当前不接后端、不做登录、不上传数据。

- 组件位置等通用状态保存在页面本地 `localStorage`
- 扩展显示配置保存在浏览器扩展存储中
- 记忆助手的数据保存在当前浏览器本机扩展存储中
- 提醒依赖当前浏览器运行，不提供跨设备同步或系统级可靠调度

如果你打算公开部署示例页，建议自行检查 `examples/` 里的本地加载地址是否需要改成你的实际资源地址。

## 开发检查

```powershell
npm run check:lib
npm run check:examples
npm run check:extension
```

## 项目结构

```text
src/                  React 组件与演示页源码
examples/             纯网页嵌入、用户脚本、浏览器接入示例
extension-src/        Chromium 扩展源码
scripts/              构建与检查脚本
dist-lib/             组件库构建产物
extension-dist/       扩展构建产物
```

## 当前范围

当前版本仍然刻意保持轻量：

- 不接后端
- 不做 AI 对话
- 不做账号体系
- 不做跨设备同步
- 默认只考虑单角色、单实例

## License

[MIT](./LICENSE)
