# 玩具实验室

面向家庭手机和平板的中文看图跟搭应用。第一阶段是独立运行的 Android 离线版，采用 Tauri 2、Vue 3、TypeScript 和 Vite。安装包内含界面、内容索引、成品缩略图和逐步教程。首次打开可直接使用，无需登录或连接服务器。

## 在安卓手机和平板上使用

将同一份 arm64 调试 APK 复制到手机或平板，点开安装。打开图鉴后点成品，再点「一步步搭」。每一步只加有深色粗边的彩色片，浅灰片已经搭好。左右滑动翻步，点放大镜查看细节。立体作品可以每次转 90°。机关作品可以在详情页拖动滑条。

开启系统的「自动旋转」，横放设备时左边看图、右边看步骤，竖放时上方看图、下方看步骤。翻步按钮固定在底部。旋转时保留当前步骤、已转过的角度和放大状态，放大后的图会重新居中。手机与平板各自保留进度。安装包只支持 Android，不适用于 iOS 或 iPadOS。

- 首页显示最近未完成的作品。收藏、完成与上次步骤按玩具和作品 ID 存在本机，默认共用一份家庭档案。
- 「材料与难度」支持填写每种材料的可用数量。填 0 表示没有，空白表示不限。返回图鉴后保留筛选和滚动位置。
- 选择「打印图纸」可勾选单篇、多篇、系列或整册，支持黑白、彩色及目录。使用 Android 系统打印服务，选择 A4 竖版。支持保存为 PDF 的设备也可以输出本地文件。
- 目前通过同包名、同签名 APK 覆盖安装来更新界面和内容。请保留构建机的调试签名。卸载或清除数据会丢失本机记录。此版本不跨设备同步，也不依赖 NAS。

## 在 Mac 上用触控板预览

在 Finder 里双击 `scripts/手机竖屏.command` 或 `scripts/平板横屏.command`。完整交付包的 `release/` 目录也有相同入口。首次会在项目的 `.tools/demo-avd/` 创建对应的 Android 模拟器。看到「玩具实验室」窗口后，双指上下滑动浏览图鉴，点按打开作品，按住拖动模拟手指。关闭该窗口会退出本次启动的模拟器，保留进度。若用默认的 Android Emulator 窗口，可以按住拖动，直接用双指滚动可能会反复停顿。

预览需要 Apple 芯片 Mac、Python 3.9 以上的 `/usr/bin/python3`、JDK 17、Android SDK 的命令行工具、平台工具、模拟器、`system-images;android-36;google_apis;arm64-v8a` 和 scrcpy 4.1。使用默认 SDK 目录或设置 `ANDROID_HOME`。从源码启动前先构建调试包。启动器优先使用 `release/` 中与项目版本相符的离线 APK，找不到时使用本地构建输出。

预览窗口通过 scrcpy 显示和操作本机模拟器中的 APK。仅当调试包运行在指定的模拟器上且启动器显式传入开关时，应用才校正滚轮位移。手机和平板正常启动时沿用系统的输入设置。

## 内容与源码分开保存

仓库只保存应用源码、图形渲染器、工具、测试和说明。家庭教程、原始文件、缩略图、测试截图和 APK 在本地管理。完整交付包有已生成的 `content/`，可直接构建。仅克隆仓库时需在本地准备内容包。

使用 Node.js 24，在工程根目录运行 `npm ci`。导入器使用本机 Chrome 或 Playwright Chromium，后者可用 `npx playwright install chromium` 安装。若使用已有的浏览器，可设置 `CHROME` 为可执行文件路径。

已有数据包时运行以下命令。

```sh
npm ci
npm run content -- --check
npm run build
```

要重新导入，可把受信任的 80 作品 HTML 和同名 A4 PDF 放到同一目录。先备份修改过的 `content/magnets/`。导入会按原稿重写这套作品、图标和渲染比对数据。六作品基础篇无法通过导入校验。

```sh
npm run import -- "/path/to/磁力片拼搭手册·80个作品.html"
npm run content
npm run content -- --check
npm run dev
```

仅在导入器的临时浏览器里运行原型初始化脚本。应用读取数据文件，使用内置绘图逻辑展示图形。详细格式、扩展步骤和校验规则见[内容包说明](docs/content.md)。

## 构建 Android 测试包

本次使用 JDK 17、Android SDK 36、Build Tools 36.0.0、NDK 28.2.13676358、Rust stable、Tauri CLI 2.13.1、Gradle 9.3.1 和 Android Gradle Plugin 9.1.0。工程中保留了定制的 Android 工程及 Gradle Wrapper。构建使用已提交的工程，重新初始化可能覆盖窗口、打印和权限配置。

```sh
export ANDROID_HOME="$HOME/Library/Android/sdk"
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
rustup target add aarch64-linux-android
npm run apk
```

输出文件为 `src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。这里的 universal 是 Gradle 的构建目录名，本命令只选了 arm64-v8a。最低 SDK 为 24，前端以 Chromium 100 为编译目标，推荐使用较新的 Android System WebView。

```sh
APK=src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk
"$ANDROID_HOME/build-tools/36.0.0/apksigner" verify --verbose "$APK"
"$ANDROID_HOME/build-tools/36.0.0/aapt" dump permissions "$APK"
adb install -r "$APK"
```

Tauri 的 [frontendDist](https://v2.tauri.app/reference/config/#frontenddist) 指向本地 `dist/`。构建时只复制清单列出的作品、图片与索引，原版 PDF 留给家长单独保存。窗口只接受本地文档导航，没有[远端授权](https://v2.tauri.app/security/capabilities/#remote-api-access)。Android 清单合并后不申请互联网或局域网访问权限。跟搭路由使用[保持屏幕常亮](https://developer.android.com/develop/background-work/background-tasks/awake/screen-on)，离开时解除。内置页面通过无参数打印接口调用 [Android 打印服务](https://developer.android.com/training/printing/html-docs)。更多构建参数见 [Tauri Android 打包文档](https://v2.tauri.app/distribute/google-play/)。

## 测试和性能复测

```sh
npm run check
npm test
npm run build
npm run e2e
npx --no-install tsx tests/visual.mjs
node tests/layouts.mjs
node tests/print.mjs
node tests/perf.mjs "/path/to/磁力片拼搭手册·80个作品.html"
```

- `npm test` 校验作品数据、每步新增量、SVG 投影、机关和扩展。仅有源码时，原稿相关用例会标记为跳过。完成导入后会在本地生成 `tests/baseline.json`。
- 浏览器自动化启动一次性回环测试服务。截图、PDF 和测量结果写入 `reports/`。打印验证需要 Poppler 的 `pdfinfo`、`pdftotext` 和 `pdftoppm`。结果见[第一阶段验证](docs/verification.md)。
- `node tests/layouts.mjs` 用 15 组尺寸分别检查横竖屏，遍历 80 个作品和 436 个步骤，检查图形、说明、操作按钮及机关滑条。
- `tests/visual.mjs` 在同一个 Chrome 中对照原矢量图与屏幕纹理，逐张检查 594 个画面。先导入原稿并运行生产构建。
- 用专用横屏平板模拟器测试性能时，先安装待测调试 APK 并开启飞行模式。设置 `ANDROID_SERIAL` 为测试设备编号，运行 `node tests/android-perf.mjs 1`，后两轮将参数改为 2 和 3。脚本会重启应用、写入测试进度、重置帧统计并模拟触摸。每轮从空白测试档案开始，保留按版本号区分的 `reports/perf-android-*.json`。请勿用日常使用的设备运行。
- 使用两台专用 Android 16 模拟器，主机 GPU 模式，开启飞行模式，首次安装调试包，先确认系统全屏提示。Pixel Tablet 为 2560 × 1600、320 dpi，Pixel 7 为 1080 × 2400、420 dpi。用 `adb devices` 确认编号，将 `ANDROID_SERIAL` 设为对应测试设备编号，平板运行 `node tests/android.mjs`，手机运行 `node tests/android.mjs --phone`。脚本从全新测试档案开始，会强停并重启应用、修改测试进度、旋转屏幕、打开系统打印预览，结束时恢复系统旋转设置并移除自己的调试端口转发。
- 为检查连续进出作品时的返回行为，可在同一专用模拟器再运行 `node tests/android-sweep.mjs`。竖屏手机追加 `--phone`。它会重新启动测试应用、逐个查看全部作品和步骤，并改写测试进度。每次操作间隔两次动画帧回调，逐件检查图形引用、完成页、返回后节点清理及图鉴复用情况。
- 在独立的 API 36 飞行模式模拟器上用空白测试档案运行 `node tests/android-input.mjs`。它会分别以普通和触控板预览模式启动，比较相同的滚轮和触摸输入。随后收藏作品、进入第 6 步并立即强制重启，检查收藏和续搭。这个测试不控制 Mac 的鼠标。
