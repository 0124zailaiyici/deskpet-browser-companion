# DeskPet Chromium Extension

这里是 `DeskPet Browser Companion` 的 Chromium 扩展源码目录。

扩展的目标不是做商店级大而全产品，而是给日常浏览网页时提供一个好用、轻量、可本地存储的团子助手。

## 功能概览

- 自动把团子注入匹配页面
- 弹窗内调整名字、尺寸、主题、静音和注入规则
- 保存页面备注与站点备注
- 为备注设置单次 / 每日 / 每周提醒
- 命中页面时通过团子气泡主动提醒
- 通知权限允许时，额外发送浏览器通知
- 支持导出和导入记忆数据

## 构建

先构建组件库：

```powershell
npm run build:lib
```

再构建扩展目录：

```powershell
npm run build:extension
```

构建输出：

```text
extension-dist/
```

## 加载到浏览器

1. 打开 `chrome://extensions`
2. 开启右上角“开发者模式”
3. 点击“加载已解压的扩展程序”
4. 选择仓库中的 `extension-dist` 目录

## 数据存储

扩展当前只做本机浏览器内存储，不接后端。

- 显示配置：浏览器扩展存储
- 记忆与提醒数据：浏览器扩展存储
- 页面内团子只读取当前页所需状态，不直接把数据发往外部服务

## 开发说明

- 扩展实际加载的是构建后的组件库资源
- 修改 `src/` 下的桌宠组件后，需要重新执行：

```powershell
npm run build:lib
npm run build:extension
```

- `extension-dist/` 是构建产物，不建议手改
- 日常开发以 `extension-src/` 为准

## 关键文件

- `manifest.json`
- `background.js`
- `content.js`
- `popup.html`
- `popup.js`
- `page/deskpet-extension-main.js`
- `page/deskpet-memory-bridge.js`
