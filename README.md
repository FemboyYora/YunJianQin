# 云间琴 · Yunjianqin

一款只专注于「弹」的治愈系自由演奏乐器：简约、小清新，没有任务、数值和广告，只有一架会随着一天时光变换天空的琴。

纯前端实现（TypeScript + Vite + Web Audio + Canvas 2D），零运行时联网依赖；同时提供Windows桌面版（Electron）与离线单文件网页版。

![云间琴界面预览](docs/preview.jpg)

## 功能

- **两种音色**：钢琴（默认）、竖琴，真实乐器采样，带山谷混响
- **12 个大调**：C大调至B大调自由切换，琴键按自然大调音阶排列并显示正确音名
- **两种键盘**：22键（默认，从C3起）与15键（从C4起），琴键造型参考《光遇》
- **延音踏板**（默认开启）：松开琴键后余音短暂延续再柔和收尽；关闭后松键即止
- **移调升八度**：全部音高+12个半音
- **按键换绑**：两套键盘独立绑定；新键被占用时自动交换；也可一键恢复默认
- **随时间变化的背景**：清晨 / 上午 / 下午 / 黄昏 / 晚上 / 凌晨六个时段，各有不同的天空与配色

## 默认键位

从低音到高音（22 键）：

```
1 2 3 4 5 q w
e r t a s d f
g z x c v b n space
```

15 键使用前 15 个：`1 2 3 4 5 q w e r t a s d f g`。

## 使用与下载

- **Windows 桌面版（推荐）**：到 [Releases](https://github.com/FemboyYora/YunJianQin/releases) 下载 `云间琴-v1.0.0-win32-x64.zip`，解压后运行 `云间琴.exe`（免安装，整个文件夹可拷贝到任意位置）。
- **离线网页版**：下载 `云间琴.html`，用浏览器打开即可；也可以在地址后加 `?time=18:30` 预览指定时段的背景。
- 桌面版快捷键：`F11` 全屏，`F12` 开发者工具；启动参数 `--time=HH:MM` 可预览指定时段。

## 开发

需要Node.js（建议20及以上）与npm；打包桌面版需要本机缓存或能够下载Electron运行时。

```bash
npm install
npm run dev        # 开发服务器 http://127.0.0.1:5173/
npm run build      # 类型检查并生成单文件页面 dist/index.html
npm run desktop    # 打包Windows桌面版到 bin/，并同步离线版 云间琴.html
npm test           # 单元测试（Vitest）
```

端到端与实机校验脚本（`npm run e2e`、`npm run verify:dist`、`npm run verify:exe`）需要本机安装Chrome。

## 目录结构

```
src/        页面、样式与核心逻辑（乐理、音频、设置、背景等）
src/assets/ 钢琴 / 竖琴采样与内联字体
desktop/    Electron主进程与桌面壳配置
tests/      单元测试
scripts/    打包、校验与测试脚本
docs/       README用图片
```

## 致谢与许可

- 乐器采样来自npm包 `tonejs-instrument-piano-mp3`、`tonejs-instrument-harp-mp3` 与 `soundfont-for-samplers`（均 MIT，分别源自 tonejs-instruments 与 FluidR3_GM）。
- 英文副标字体为 Cormorant Garamond（SIL OFL）；中文字体由Noto Sans SC子集化；音名使用系统Segoe UI。

作者：**男娘沫兮花落喵（[FemboyYora](https://github.com/FemboyYora)）**

本项目基于 [MIT License](LICENSE) 开源。
