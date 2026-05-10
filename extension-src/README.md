# DeskPet Chromium Extension

这是 `DeskPet Browser Companion` 的 Chromium 扩展源码目录，适合自己本地加载使用。

## Build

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

## Load Into Browser

1. 打开 `chrome://extensions`
2. 开启右上角开发者模式
3. 点击“加载已解压的扩展程序”
4. 选择仓库里的 `extension-dist` 目录

## What It Supports

- 自动在当前网页中挂上团子
- 通过扩展弹窗调整名字、尺寸、主题、静音和开场白
- 保存配置到浏览器同步存储
- 对当前页面尽量即时应用最新配置

## Development Notes

- 扩展实际加载的是构建后的组件库资源
- 如果修改了 `src/` 下的桌宠组件，需要重新运行：

```powershell
npm run build:lib
npm run build:extension
```

- `extension-dist/` 是构建产物，不建议直接手改
- 建议提交 `extension-src/` 和构建脚本，按需本地重新打包

## Related Files

- `extension-src/manifest.json`
- `extension-src/content.js`
- `extension-src/page/deskpet-extension-main.js`
- `extension-src/popup.html`
- `extension-src/popup.js`
