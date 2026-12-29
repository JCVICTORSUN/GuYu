# 构建谷屿 v1.4.1 / Build from source

[中文介绍](README.md) · [English](README.en.md) · [下载此版本的 APK](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.4.1/Guyu-1.4.1-Android.apk)

| 项目 | 值 |
| --- | --- |
| 包名 | `com.jcvictor.guyu.collect` |
| 版本 | 1.4.1 · 构建 13 |
| 最低系统 | Android 9，API 28 |
| 编译与目标 SDK | Android 36 |
| 入口 | [MainActivity.java](src/main/java/com/jcvictor/guyu/collect/MainActivity.java) |
| 本地数据 | [Ledger.java](src/main/java/com/jcvictor/guyu/collect/Ledger.java) |
| 界面与逻辑 | [src/main/assets/ui](src/main/assets/ui) |

## 本地编译

在本机准备 Python 3.10 或更高版本、JDK 17、Android SDK Platform 36、Build Tools 36.0.0。`JAVA_HOME` 指向 JDK，`ANDROID_HOME` 指向 Android SDK。脚本只使用 Python 标准库和本机 SDK 工具，无需 Gradle。命令在仓库根目录运行。

```sh
python build.py
```

输出 `build/Guyu-1.4.1-local.apk`。本地开发密钥保存在 `ANDROID_USER_HOME` 指向的目录，未设置时放在 `~/.android/guyu-local.p12`。这是使用公开测试口令的本地开发密钥，只适合测试。请勿用于正式分发。开发包与发布包的签名不同，请用独立的模拟器或测试设备，避免影响已有收藏。

只生成对齐后的未签名包可运行 `python build.py --unsigned`。发布者的签名密钥不在仓库中。

## 自动化测试

本版的业务测试可用 Node.js 运行。界面测试另外需要 Playwright 和 Chromium，可以用 `CHROME` 指定本机 Chrome 的完整路径。测试所用的 Android 接口由内存里的测试账本模拟，运行时不会打开手机中的收藏。可选的 `GUYU_SHOTS` 指向已有的截图目录。

```sh
node tests/payments.cjs
node tests/collection.cjs
node tests/directions.cjs
node tests/fee.cjs
node tests/flows.cjs
node tests/ip-manager.cjs
node tests/layout.cjs
node tests/model.cjs
node tests/motion.cjs
node tests/resale.cjs
node tests/review.cjs
node tests/swipes.cjs
node tests/trade-model.cjs
```

## 网页版

在 `pwa` 目录安装 `package.json` 中的开发依赖并运行 `npm run build`，输出目录为 `pwa/dist`。部署和跨版本测试见 [PWA 说明](pwa/README.md)。统计与反馈服务独立部署，见 [服务说明](server/telemetry/README.md)。

## 核对发布包

[SHA256SUMS.txt](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.4.1/SHA256SUMS.txt) 的首列是对应文件的 SHA-256。在包含 APK 的目录打开 PowerShell，运行下面的命令核对结果。

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\Guyu-1.4.1-Android.apk'
```

```text
5F87410187D7805971F699EF9F206CE6AF5322220DACD9A3CB6C02F5FF4645B0
```

还可以用 Android SDK 工具验证 APK 签名。

```sh
apksigner verify --verbose --print-certs Guyu-1.4.1-Android.apk
```

发布证书的 SHA-256 为 `cc72840a4994b19aab9b43d7141a6a8e0aaf0abb6a0a718b04667f95bed99030`。

## English build notes

Install Python 3.10+, JDK 17, Android SDK Platform 36 and Build Tools 36.0.0. Set `JAVA_HOME` and `ANDROID_HOME`. Run `python build.py` from the repository root for a locally signed test APK, or add `--unsigned` for a zip-aligned unsigned APK. No Gradle download is required.

The development keystore uses a public test password. Keep it out of production. Use a separate test device or emulator because a local signature cannot replace the distribution build. The official APK digest and certificate fingerprint appear above.
