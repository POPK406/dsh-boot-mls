# dsh-boot-mls · DSH NEXT 冷启动动画装配插件

把「透明冷启动 + 全屏鲸鱼揭幕 + 色块擦除进入界面」这套启动动画装到任一台 **DSH NEXT**（dsh-desktop-next **2.0.21-next**，本版已校验）上，并把启动器、桌面快捷方式、还原链路一起配好。

新版壳重写时（`main.js` 换锚点、`ready-to-show` 处理器改写等）用通用移植器 `bin/port.cjs` 从当前安装目录重新生成补丁；2.0.19 → 2.0.20 的历史差异留在 `bin/port-mls-2.0.20.cjs` 里备查。

此外附带一层**冷启动视觉增强**（v3）：透视入场、五层绿框共用一台摄影机做弯曲包络、故障抖动，以及冲屏到画布的同轴交接。样式集中在 `bin/startup-effects.css`，可用 `bin/apply-effects-to-main.cjs` 叠加到任意已打补丁的 `payload/main.js` 上，也可整层不装。

> 动画不是本仓库原创。**出处见下节「来源与致谢」**——图形与引擎来自 MLS 主题包，本仓库只做「装配 / 落位 / 一键还原」这层壳。

## 来源与致谢

这套动画的**图形、时间轴与两段引擎代码**来自作者 **ALPDM00** 的两个 MIT 主题包：

| 用途 | 仓库 | 版本 / 许可 | 本包用到的文件 |
| --- | --- | --- | --- |
| **原 Web 版**（`web` profile 的 MLS 主题） | [ALPDM00/dsh-theme-mls](https://github.com/ALPDM00/dsh-theme-mls) | v0.2.0 · MIT | `src/boot/engine-intro.js`、`src/boot/boot.css`、`assets/boot/*` |
| **Harness 马拉松 UI 包**（`desktop` profile 专版，本动画的直接来源） | [ALPDM00/dsh-theme-mls-desktop](https://github.com/ALPDM00/dsh-theme-mls-desktop) | v0.5.1 · MIT | `src/boot/engine-marathon.js`（马拉松点阵/红波引擎）、`src/boot/engine-intro.js`（鲸鱼 → 五帧 HUI → 蓝板放大）、`src/boot/boot.css`（时间轴自定义属性）、`src/boot/done.{css,html}`、`assets/boot/{green-logo,blue-pixel,invert-blue-pixel}.png` |

进一步说明：

- 两段引擎最早来自一份独立页面 **`启动动画.html`**（作者原话「Extracted from the standalone boot animation (启动动画.html)」），主题包把它改成「作用域收敛到 `#dshMarBootHost`、去掉空格/点击重播、由宿主 driver 调用」的注入形态。本仓库内嵌的 `MLS_BOOT_HTML` 就是这一形态的产物（`dsh-theme-marathon` + `dsh-theme-mls-desktop` 两段脚本 + 配套 CSS/DOM/base64 图）。
- 派生关系已按字节核对：`payload/main.js` 与 `ALPDM00/dsh-theme-mls-desktop@main` 的 `src/boot/engine-marathon.js`（46,976 字符）、`src/boot/engine-intro.js`（11,766 字符）存在多段 100+ 字符的逐字相同代码行，且共享 `dshMarBootHost`、`mb-hui-*`、`__mbIntroStart`、`SOLID_COVER_AT` 等全部内部标识。
- 另有一个同内容的镜像仓库 [Oblivion-Ice/dsh-theme-mls-desktop](https://github.com/Oblivion-Ice/dsh-theme-mls-desktop)，内容与 ALPDM00 版一致；请以 ALPDM00 上游为准。
- 主题包声明「全部图形由插件在运行时程序化生成，不含任何 Bungie / Marathon 的版权素材」。本仓库同样不含此类素材，仅转载 MIT 许可下的代码与程序化图形。
- 若你是上游作者并希望调整署名或移除派生内容，提 issue 即可，会尽快处理。

## 本仓库做了什么（与主题包的分工）

主题包能在**已装好主题**的环境里播放动画；但 DSH NEXT 的启动首帧写死在壳子（`app.asar`）里，插件层拿不到首帧，所以必须改壳。本仓库负责这一层：

```
bin/install.cjs          装配入口：校验壳版本 → 重建补丁包 → 备份原版
bin/rebuild.cjs           asar 重建核心（头 pickle、逐条 SHA-256、payload 不留缝隙）
bin/asar.cjs            asar 只读解析（条目定位、findInstall）
bin/verify-rebuild.cjs  重建产物全量校验（布局 / 边界 / 完整性 / 语法 / 注入标记）
bin/apply-effects-to-main.cjs  把 bin/startup-effects.css 视觉层叠加到已打补丁的 main.js
bin/startup-effects.css        冷启动视觉增强样式（v3，可整层不用）
bin/port.cjs                   通用移植器：把 payload/mls-block.js 装进任意新版壳的 main.js
bin/port-mls-2.0.20.cjs        2.0.19 → 2.0.20 的历史移植脚本（备查）
bin/install-2.0.20.cjs         一键：重建 + 校验 + 装启动器
payload/main.js         打过补丁的 lib/main.js（含 mlsBootOverlay 覆盖层控制器）
payload/mls-block.js    覆盖层本体（含 MLS_BOOT_HTML 与 mlsBootOverlay），移植时插入新版 main.js
payload/web-document.js 打过补丁的 lib/web-document.js（首帧 + 抑制主题二次动画）
payload/manifest.json   期望的原版文件摘要（版本校验）
payload/Launcher.cs     原生冷启动器源码（C# / WinForms）
payload/DSH-Boot-MLS.exe 编译好的启动器
payload/proxy-ca-*.pem  本机 TLS 中间代理根证书（可选，测网时用）
tools/make-manifest.cjs 从当前安装的壳重新生成 payload/manifest.json（版本 + 两个 stock 哈希）
```

装配逻辑：

1. 只读校验 `resources/app.asar` 里 `lib/main.js` 与 `lib/web-document.js` 的 SHA-256 是否与 `payload/manifest.json` 一致（版本不符则拒绝，需 `--force` 或重新生成清单）；
2. 用 `payload/*` 替换这两个文件，重建出 `resources/app.asar.mls-transparent`（**不碰正在运行的原版**），其余条目逐字节校验一致；
3. 首次把原版备份为 `resources/app.asar.stock-mls`；
4. 原生启动器 `DSH-Boot-MLS.exe` 负责：关掉残留进程 → 换补丁包 → 启动 → 45 秒内检测到窗口即保留，否则自动回滚并弹窗说明、此后不再尝试；日志 `%LOCALAPPDATA%\mls-boot\launcher.log`。

重建产物的自检（`bin/verify-rebuild.cjs`）会确认：头部 pickle 布局正确、所有 packed 条目在文件界内且相互衔接（`nonContiguous: 0`）、每条 SHA-256 与 4MB 分块摘要都可复算、`lib/main.js` 与 `lib/web-document.js` 能通过 `node --check`（按 ES module 解析）、且启动覆盖层与视觉增强的关键标记齐全。

## 手动装配（不装插件）

```powershell
# 1) 生成补丁包（只写 app.asar.mls-transparent，不动 app.asar）
node bin/install.cjs --check        # 只校验，不写文件
node bin/install.cjs                # 生成补丁包 + 备份原版

# 2) 冷启动：完全退出 DSH NEXT（含托盘），双击
payload\DSH-Boot-MLS.exe            # 或装到 %LOCALAPPDATA%\mls-boot\ 后建桌面快捷方式
```

还原：`payload\DSH-Boot-MLS.exe` 失败会自动回滚；手动还原把 `resources\app.asar.stock-mls` 覆盖回 `resources\app.asar` 即可，或删掉 `%LOCALAPPDATA%\mls-boot\state.json` 让启动器下次重试。

## 新版移植（壳被重写后）

DSH NEXT 每次升级都会整目录替换 `resources`，同时可能重排 `lib/main.js` 的结构（2.0.20 把 `main.js` 从 349KB 砍到 254KB 并改写了 `createWindow`；2.0.21 又把它改成 273KB、`ready-to-show` 处理器变成四行带 `maximize` 判断的块、electron import 里已带 `screen`）。这时旧 `payload/main.js` 无法直接套用，用通用移植器重建：

```powershell
# 1) 从当前安装目录重新移植（读取 resources/app.asar，输出到 <out>）
node bin/port.cjs "C:\Users\<你>\AppData\Local\Programs\DSH NEXT" out
# 2) 叠加视觉增强层
node bin/apply-effects-to-main.cjs out\main.js out\main-effects.js
# 3) 用新版原版 asar 重建补丁包
node bin/rebuild-asar.cjs "<安装目录>\resources\app.asar" app.asar.mls-transparent ^
  "lib/main.js=out\main-effects.js" "lib/web-document.js=out\web-document.js"
# 4) 全量校验（应输出 problems: []）
node bin/verify-rebuild.cjs app.asar.mls-transparent --expect-effects
```

`port.cjs` 做四件事：补 `screen` 进 electron import（已有则跳过）、在 `const WINDOWS_CAPTION_FILL = "#00000000";` 之后插入 `payload/mls-block.js`、把 `createWindow()` 里 `ready-to-show` 的处理器包成 `mlsBootOverlay({ win: window, reveal })`、给负责注入首帧的 `web-document` 模块追加 `mar.boot.played` 标记。跑完它会自检四个锚点是否都落地。

2.0.24 起 `lib/web-document.js` 拆成了 re-export 门面 + 实现模块 `lib/web-document-<hash>.js`（2.0.24 是 `lib/web-document-BjG9-N6z.js`），真正的 `LOADING_STYLE`/`APP_BOOT_SCRIPT` 注入在实现模块里。`port.cjs` 会扫描 `lib/web-document*.js` 找到带注入锚点的那个，并把来源写到 `out\web-document-path.txt`；`install.cjs` 按这个路径把补丁写回原条目。

移植完成后把 `out\main-effects.js` 覆盖到 `payload/main.js`、`out\web-document.js` 覆盖到 `payload/web-document.js`、`out\web-document-path.txt` 覆盖到 `payload/web-document-path.txt`，再用 `node tools/make-manifest.cjs`（或手改）更新 `payload/manifest.json` 里的版本与两个 stock 哈希，`bin/install.cjs` 就能在新版上正常装配。

> asar 头部要点（自己写工具时必看）：`payloadStart = 8 + pickleSize`，**不是** `16 + jsonLen` —— JSON 头会按 4 字节对齐补 `\0`，用 `16 + jsonLen` 会整体错位 N 个字节、读出来的文件哈希全不对。

## 已知边界

- 只改壳内 `lib/main.js` 与 `lib/web-document.js`，**不碰主题插件、不碰 profile、不碰 DSH 配置**。
- 原生标题栏按钮在动画期间不隐藏（上游桌面版靠主题的壳补丁做这块，本包没做）。
- 每次冷启动播一次；刷新页面、从托盘再打开不重播。
- **DSH NEXT 自动升级会整包替换 `resources` 目录，补丁包、stock 备份、启动器会一并消失**——这时启动器会弹「没有找到补丁包」并退回原版启动。升级后：`node tools/make-manifest.cjs` 刷新清单 → 壳结构若有变化先 `node bin/port.cjs` 重新移植（见上节）→ `node bin/install.cjs` 生成补丁包 → 重新部署 `payload\DSH-Boot-MLS.exe`。本版针对 **2.0.24-next** 的壳生成（2.0.24 把 `main.js` 从 2.0.21 的 273KB 涨到 346KB，`ready-to-show` 处理器改为四行带 `maximize`/`quitting` 判断的块；`lib/web-document.js` 变为 re-export 门面、实现移到 `lib/web-document-BjG9-N6z.js`），移植差异由 `bin/port.cjs` 自动处理。

## 视觉增强层（可选）

`bin/startup-effects.css` 是叠加在启动覆盖层上的增强样式，`bin/apply-effects-to-main.cjs` 会把它的 CSS 与三个钩子（标志入场、标题入场、五框共用摄影机）注入 `payload/main.js` 的 `MLS_BOOT_HTML` 里：

```powershell
node bin/apply-effects-to-main.cjs payload\main.js payload\main.js   # 就地叠加（幂等，按 V3 标记去重）
```

要点：五层绿框不再是各自固定倾角，而是由一条共享包络（`--mb-bend-y` / `--mb-bend-x` / `--mb-scale`）统一驱动，起飞期间只改 `transform`（无 filter/阴影重绘），因此不会互相穿插或抖动；冲屏收尾与马拉松画布用同一根 1400px 透视轴衔接。若不喜欢，重跑一次不带该层的 `bin/install.cjs`（用 git 恢复 `payload/main.js` 后重建）即可去掉。

## Git 推送（本机已就绪）

本机已装 MinGit 2.56（`C:\Program Files\Git`），全局身份 `POPK406 <POPK406@users.noreply.github.com>`，`origin` 已带凭据，直接：

```powershell
cd <仓库目录>
& 'C:\Program Files\Git\cmd\git.exe' add -A
& 'C:\Program Files\Git\cmd\git.exe' commit -m "update"
& 'C:\Program Files\Git\cmd\git.exe' push
```

## 许可

本仓库装配层代码 MIT。`payload/main.js` 内嵌的引擎与图形来自 [ALPDM00/dsh-theme-mls-desktop](https://github.com/ALPDM00/dsh-theme-mls-desktop)（MIT）与 [ALPDM00/dsh-theme-mls](https://github.com/ALPDM00/dsh-theme-mls)（MIT），版权归原作者。
