<div align="center">
  <img src="public/logo.webp" width="84" alt="">
  <h1>玩具实验室</h1>
  <p>和孩子一起看图搭磁力片、折纸。每次做一步，随时接着玩。</p>
  <p><strong><a href="https://github.com/sandrewzq/toy-lab/releases/latest/download/ToyLab-android-arm64.apk">⬇ 下载 Android 安装包</a></strong>　·　<a href="https://github.com/sandrewzq/toy-lab/releases">所有版本与更新说明</a></p>
  <p>Android 7.0 及以上 · ARM64 手机和平板 · 支持横竖屏 · 全部教程离线可用</p>
  <img src="docs/images/home.webp" alt="玩具实验室平板首页，可选择磁力片和折纸" width="760">
</div>

## 第一次玩

1. 用安卓设备点上面的下载链接，打开 **ToyLab-android-arm64.apk** 安装。若进入版本页面，在 Assets 下选这个文件。Source code 是开发用的源码。
2. 在首页选玩具。磁力片可以先选平面作品，折纸可以从四步的小帆船开始。
3. 点成品图查看材料，选择「一步步搭」或「一步步折」。左右滑动翻步，点放大镜看细节。

| 磁力片 · 79 件，585 步 | 折纸 · 26 件，169 步 |
| --- | --- |
| ![平板上的磁力片图鉴](docs/images/magnets.webp) | ![平板上的折纸图鉴](docs/images/origami.webp) |
| 先按手里的方片、三角片数量筛选。彩色片是这一步要加的，浅色片是已经搭好的。 | 按难度选作品，查看需要的纸张形状。跟着箭头折，看右边的图核对结果。 |
| ![立体磁力片逐步拼搭](docs/images/guide.webp) | ![折纸小船步骤示意](docs/images/fold.webp) |

### 看不清，或者想明天继续？

- **转个方向看**　立体作品可以转面。点「逐片看」排查被挡住的零件，点「对照成品」看整体。带机关的作品还可以拖动滑条。
- **收藏和续做**　点爱心收藏，回到首页点「继续玩」接着上次的步骤。做完的作品可以在「我的作品」找到。
- **手机也能用**　开启系统自动旋转，横屏左右对照，竖屏上下看图。旋转时保留当前步骤。

<p align="center">
  <img src="docs/images/phone.webp" width="23%" alt="手机竖屏首页">
  <img src="docs/images/motion.webp" width="70%" alt="可拖动滑条的磁力片机关演示">
</p>

## 家长常见问题

**需要注册、联网或另外下载教程吗？**

不用。安装包已含两类教程，应用不申请网络权限。收藏和进度只存在本机，设备之间不会同步。

**怎样更新？**

从本页下载新版 APK，直接覆盖安装。请勿先卸载或清除应用数据。早期调试版和正式版可同时安装，调试版的收藏和进度不会自动转入正式版。

**支持苹果设备吗？**

目前只提供 Android ARM64 安装包，iPhone 和 iPad 无法安装。

**实物搭不稳怎么办？**

建议家长陪同试做。不同套装的厚度和吸力有差异，部分结构需要先分组搭好或用手扶住。所有教程尚未逐件完成实物验证。欢迎在 [问题反馈](https://github.com/sandrewzq/toy-lab/issues) 留下作品名、步骤、设备型号和遇到的问题，无需提供儿童照片或个人信息。

## 开发与内容

应用使用 Tauri 2、Vue 3、TypeScript 和 Vite。公开仓库提供客户端、渲染器、工具和可独立运行的小屋示例。完整教程随 APK 提供，原始手册和内部审校记录不在仓库中。

[运行示例与构建](docs/development.md) · [制作内容包](docs/content.md) · [版本记录](CHANGELOG.md) · [使用与权利说明](NOTICE.md)
