# 玩具实验室开发指南

安装应用请直接到[版本页](https://github.com/sandrewzq/toy-lab/releases)下载 APK。下列命令在仓库根目录执行。

## 新克隆的仓库

使用 Node.js 24 和 npm。公开源码不含家庭教程库。以下命令会在空白工程生成一个三步磁力片小屋示例，已有 `content/` 时会停止，不覆盖原有作品。

```sh
npm ci
npm run example
npm run dev
```

根据[内容包规范](content.md)添加作品后执行 `npm run content` 更新缩略图和索引。完整家庭库同时含磁力片与折纸时，这一步也会生成[木质轨道图鉴](railway.md)。运行 `npm test` 和 `npm run build` 检查数据和生产构建。涉及完整内容、原稿或历史报告的测试需要本地资料，缺少资料时会跳过。浏览器全库测试使用已安装的 Chrome，或先运行 `npx playwright install chromium`。

## Android 构建

安装 JDK 17、Android SDK 36、Build Tools 36.0.0、NDK 28.2.13676358、Rust stable 和 Android ARM64 编译目标。保留仓库中的 Android 工程，避免重新初始化覆盖手势、权限和混淆规则。

```sh
export ANDROID_HOME="$HOME/Library/Android/sdk"
export NDK_HOME="$ANDROID_HOME/ndk/28.2.13676358"
export PATH="$ANDROID_HOME/platform-tools:$PATH"
rustup target add aarch64-linux-android
npm run apk
```

本地调试包为 `src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk`。包名带 `.debug`，与正式版相互独立。Apple 芯片 Mac 安装好 Android 36 Google APIs ARM64 模拟器镜像和 scrcpy 后，可以双击 scripts 下的手机竖屏或平板横屏启动器预览。启动器会优先查找 release 目录里同版本的调试包。

## 维护者发布

1. 备份正式签名。构建机使用仓库外的 `~/.config/toy-lab/release.p12`，别名 `release`，密码存放在 macOS 钥匙串的 `cn.home.toylab.signing` 项，账户为 `release`。私钥及密码请分开加密备份，切勿提交。签名工具校验正式证书指纹。
2. 用 `node scripts/release.mjs --set X.Y.Z` 更新应用版本。在 docs/releases 下写版本说明和各玩具作品数，更新 CHANGELOG 与 README。运行 `npm run content`、`npm run review`，复核内容来源与手工提示。仅提交应用、工具、公开说明、已检查的展示图。检查暂存区后提交。
3. 在已提交的干净工作区运行 `npm run release`，本地构建、验证并签名。产物位于 `reports/<版本>-public/`。已有产物可以用 `npm run release:check` 复查签名、架构、包名、权限、校验值。
4. 在独立的 Android 16 飞行模式模拟器上，为横屏平板和竖屏手机分别运行 `ANDROID_SERIAL=emulator-编号 npm run release:smoke`。命令会安装正式 APK、重启应用并检查三个图鉴及返回路径，记录安装包摘要。另行试用跟搭、转面、重启续做。调试包的 WebView 自动化无法替代正式版启动测试。
5. 经授权后推送 main，在相同提交上打 `vX.Y.Z` 标签并推送标签。用 `npm run release:publish` 发布。工具检查远端提交、版本和两种方向的测试记录，只上传固定名称的 APK 与 SHA256SUMS。发布后匿名下载两个文件，执行 `shasum -a 256 -c SHA256SUMS` 并与本地比对。
6. `npm run archive:local` 仅生成家庭内部归档，可能包含原稿、教程和审校记录，禁止将归档作为公开附件。

浏览器端到端、布局和图像测试针对完整教程库。调试版安卓回归可在全新的独立设备运行 `node tests/android.mjs` 和 `node tests/android-sweep.mjs`，手机加 `--phone`。这些命令会修改测试档案。日常使用的设备请勿作为自动化测试目标。
