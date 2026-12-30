# 构建与测试

[项目首页](../README.md) · [玩家指南](guide.md) · [发布记录](https://github.com/DongMuqing/QipaiClub/releases)

## 运行网页

推荐 Node.js 22 或 24。依赖版本由 `package-lock.json` 锁定。在仓库根目录运行以下命令。

```sh
npm ci
npm run dev
```

打开 <http://127.0.0.1:5173/>。开发服务在请求页面时重新构建，修改源码后刷新即可。需要换端口时可以设置环境变量 `PORT`。本地服务只监听回环地址，创建局域网房间才会启动独立的房间端口。

| 命令 | 结果 |
| --- | --- |
| `npm run typecheck` | 运行 TypeScript 类型检查 |
| `npm test` | 运行麻将、扑克、账本、服务预设、模型请求、骰子和局域网房间逻辑测试 |
| `npm run build` | 生成可直接打开的 `dist/index.html` 和供应用打包的同一页面 `dist/full/index.html` |
| `npm run verify` | 顺序执行类型检查、规则测试和网页构建 |
| `npm start` | 通过本地服务运行已经构建的页面 |
| `npm run previews` | 在安装 Chrome 且完成网页构建后，将大厅和牌桌截图写入版本目录下的 `预览` 文件夹 |

## 代码导览

- [src/main.tsx](../src/main.tsx) 管理大厅、牌桌、对话框、单机决策和存档恢复。[src/lobby/session.ts](../src/lobby/session.ts) 管理余额、单机进度和结算记录。
- [src/game](../src/game) 实现麻将的牌局状态、合法操作、计分和本地策略。[src/poker](../src/poker) 包含两种扑克的牌型、下注轮次、分池与 AI。对局配置的数值范围集中在 [stakes.ts](../src/game/stakes.ts)。
- [src/ai](../src/ai) 负责协议适配、接口地址、请求数据和回答解析。模型只在当前合法选项中选择编号，规则引擎负责执行。
- [src/lan/core.ts](../src/lan/core.ts) 中的 `RoomCore` 运行在房主端。房间用 `rev` 表示状态变化，用 `turn` 校验操作是否仍适用于当前阶段。同一阶段可以接收不同座位的换牌与定缺，重复提交会被拒绝。客席端仅收到为自己生成的牌局视图。
- [src/lan/transport.ts](../src/lan/transport.ts) 连接房间逻辑和各端 HTTP 服务。三端适配代码位于 [scripts/lan.mjs](../scripts/lan.mjs)、[desktop/LanHost.cs](../desktop/LanHost.cs) 和 [android/LanHost.java](../android/LanHost.java)。
- [src/art](../src/art) 存放 SVG 图形、头像、牌面和本机图片管理。脚本、样式和内置图形会随网页一起打包，单机不依赖外部图片服务。

### 模型接入

[catalog.ts](../src/ai/catalog.ts) 保存厂商、地区和套餐对应的协议地址，结构参考 [Magpie 的公开预设](https://github.com/yetone/magpie/blob/20db4b1f37a5011343229571fb4583fa8e5d0964/internal/provider/presets.go)。图标来自 LobeHub Icons 和 Magpie，授权文本见 [icons-LICENSE.txt](../src/art/icons-LICENSE.txt) 和 [magpie-LICENSE.txt](../src/art/magpie-LICENSE.txt)。头像随网页内嵌，识别模型时不会把服务地址或模型名提交给图标站。

- [wire.ts](../src/ai/wire.ts) 将基础地址或完整接口地址转换为请求，区分模型列表和推理地址。自定义服务保留用户给出的路径。纯数字模式和 Grok 结构化请求的协商由 [client.ts](../src/ai/client.ts) 处理。
- [answers.ts](../src/ai/answers.ts) 读取最终答案、流式文本或决策接口的 `answers.move.choice`，校验唯一编号和范围。模型返回的原文不会显示为报错。
- [Providers.tsx](../src/ui/Providers.tsx) 实现预设、协议选择、同站配置和分座。识别顺序为手动选择、模型标识、路由前缀、模型列表厂商元数据、服务默认图标。旧版中已移除的预设会按自定义服务读入。
- 新增协议时需同步修改 Node、Windows 和 Android 的请求路径与认证头白名单。四种传输方式都限制跳转。测试只在本机生成模拟回复，真实服务的账号权限、限额与可用区域以服务商为准。

### 聚会骰盅与房间同步

[ShakeDetector.java](../android/ShakeDetector.java) 使用单调时间戳，按至少 50 毫秒的间隔比较加速度，识别间隔 85～630 毫秒的两次有效脉冲。第二次脉冲到达时触发，持续摇动不会重复掷骰。短暂的冷却能避免点击、马达和传感器同时触发。[DiceMotion.java](../android/DiceMotion.java) 只向页面报告识别成功的手势。退到后台或离开骰盅会注销监听并停止振动。

[DiceRound](../src/dice/round.ts) 在房主端每局为实际参与者各生成一次点数。开盅前，返回的视图仅包含各座位是否已摇，以及已摇玩家本人的点数。首个开盅请求固定本局结果，后续请求读取相同汇总。提前开盅也包含尚未摇的玩家。房间校验座位凭证和局号，点数不由客席提交。掉线重连可恢复本局，替补新玩家无法查看前任的骰子。传输仍为局域网明文 HTTP，房主掌握全局数据。

[roll.ts](../src/dice/roll.ts) 用 `crypto.getRandomValues` 取字节，舍弃 252～255，给每种点数留下 42 个等概率值。[Scene.tsx](../src/dice/Scene.tsx) 用 Canvas 绘制立方体面、点阵、旋转与衰减弹跳。[Tray.tsx](../src/dice/Tray.tsx) 监听骰盘实际尺寸，单颗边长小于 23 个 CSS 像素时只展示汇总。动画帧率和屏幕方向不会更改已生成的点数。[DiceRoom.tsx](../src/dice/DiceRoom.tsx) 只保存数量、模式与开关，盖盅时从界面和无障碍描述中一起隐藏结果。

## 构建 Windows 版

在 Windows x64 上使用 .NET Framework 4.8 的 C# 编译器、`curl.exe` 和 `tar.exe`。首次运行会从 NuGet 获取固定版本的 WebView2 SDK，并检查 SHA-256。

```powershell
npm run desktop
```

[Windows 构建脚本](../scripts/desktop.mjs) 把应用图标、WebView2 组件、许可声明和游戏页面嵌入 EXE。运行时需要系统安装 Microsoft Edge WebView2。生成的 EXE 没有 Windows 发布者签名。

## 构建 Android 版

准备 JDK 17 或 19、Android SDK Platform 36 和 Build Tools 36.0.0。将 `JAVA_HOME` 指向 JDK 根目录，`ANDROID_HOME` 指向 SDK 根目录。

```sh
npm run android
```

[Android 构建脚本](../scripts/android.mjs) 调用 `aapt2`、`javac`、D8、`zipalign` 和 `apksigner`，无需 Gradle。应用包名为 `cn.chuanma.club`，最低 API 26。构建结束后检查 APK 签名和对齐。

首次构建会在当前用户的 `ChuanmaBuild/signing` 目录生成签名资料，Windows 上位于 `%LOCALAPPDATA%` 下，口令受 DPAPI 保护。可以用 `CHUANMA_SIGNING_DIR` 指定已有签名目录。请妥善备份签名资料并限制文件访问。使用另一份密钥签名的 APK 无法覆盖安装现有版本。不要把签名文件、密钥或口令提交到仓库。

## 生成发行文件

在同时具备上述环境的 Windows x64 电脑上运行以下命令。`test:release` 还需要 Chrome。

```powershell
npm run package
npm run test:release
```

版本号取自 [package.json](../package.json)。`release/v<版本号>/` 中的 `棋牌小馆/` 目录是完整包的工作目录，同级的下列文件用于发布。

| 文件名后缀 | 内容 |
| --- | --- |
| `-windows-x64.exe` | Windows 单文件程序 |
| `-android.apk` | 签名后的 Android 安装包 |
| `-web.html` | 可以离线使用的单文件网页 |
| `-bundle.zip` | 三端文件、便携网页服务和第三方许可 |
| `SHA256SUMS.txt` | 以上四个文件的 SHA-256 |

[打包脚本](../scripts/package.mjs) 核对 EXE 和 APK 内的页面与当前网页构建一致，再按允许的文件列表压缩并逐项解压比对。[发行测试](../tests/release.mjs) 复核校验清单、单独附件和解压后文件，实际启动本地网页服务和 EXE，测试开房、入座、换牌、解散、模型请求和系统加密存储。源码由 GitHub 根据版本标签提供。

在下载目录中用 `Get-FileHash -Algorithm SHA256 .\QipaiClub-v3.4.0-android.apk` 查看单个文件的校验值。在支持 `sha256sum` 的系统上，下载四个文件与校验清单后也可执行 `sha256sum -c SHA256SUMS.txt`。

## 验证规则与界面

日常检查使用 `npm run verify`。如需扩大随机对局样本、穷举三张和五张牌型，可在 PowerShell 中运行以下命令。

```powershell
$env:ROUNDS = '8000'
$env:EXHAUSTIVE = '1'
npm test
```

`ROUNDS` 是每种游戏的模拟局数。穷举检查对照标准牌型数量，覆盖 22,100 种三张牌和 2,598,960 种五张牌。

先执行 `npm run build`。浏览器用例使用 Playwright Core 调用已安装的 Chrome。模型测试默认使用本机模拟接口，无需真实 Token。联机测试请逐项运行，避免互相占用测试端口。

| npm 脚本，用 `npm run` 执行 | 验证内容 |
| --- | --- |
| `test:browser`、`test:layout` | 单机、恢复对局、模型绑定、各人数桌面与手机布局 |
| `test:grok`、`test:appearance` | Grok 自定义接口协议和合法动作、自选图片与本机持久化 |
| `test:providers` | 本机模拟服务，验证请求头、完整地址、同站分座、模型别名和跨牌桌头像 |
| `test:dice`、`test:android-dice` | 前者通过模拟应用接口验证横竖屏、计数与隐藏状态，后者在 Android 模拟器注入加速度并检查系统振动服务、后台切换和离场 |
| `test:picker`、`test:android-picker` | [统一选择弹窗](../src/ui/Picker.tsx) 的触屏、键盘、搜索、嵌套返回和席位联动，浏览器另测旧配置迁移 |
| `test:shake` | JDK 验证 20～200 Hz 采样下的短摇、脉冲间隔、连续动作去重、手动点击和恢复 |
| `test:lan-dice` | 九个浏览器客户端，每人 99 颗，逐家核对私看、重连、并发开盅、提前开盅、汇总和连续三局 |
| `test:android-room-dice` | Android 和浏览器双向开房，手势、盖盅、跨端汇总和下一局 |
| `test:opening`、`test:reactions` | 四位玩家同时选牌和定缺、表情、弃牌保密和结算亮牌 |
| `test:series` | 自定义底豆、封顶、盲注和局数，局间暂停、恢复、下一场归零 |
| `test:lan`、`test:lan-full` | 独立客户端入座、刷新续座、八人炸金花和九人德州的结算一致性 |
| `test:room-close` | 延迟客席接收解散通知、离线超时和重新开房 |
| `test:desktop`、`test:desktop-lan` | Windows 程序、模型请求、加密存储及与浏览器互相开房 |
| `test:android`、`test:android-table`、`test:android-art` | 安卓启动、密钥存储、横屏、表情、图片选择和恢复 |
| `test:android-scan`、`test:android-lan`、`test:native-lan` | 安卓扫码、截图识别、与浏览器和 Windows 双向联机 |

### Android 测试环境

应用测试需要先构建对应平台。安卓用例只使用名为 `Chuanma`、端口为 `5586` 的专用模拟器。[测试辅助程序](../tests/avd.mjs) 会检查模拟器名称、安装 APK 并清除该模拟器中的游戏数据。推荐 Android 16、960 × 2100、400 dpi。请勿使用存有个人进度的设备。

扫码测试先运行 `node tests/camera-fixture.mjs`，然后用参数 `-camera-back imagefile:图片绝对路径` 启动上述模拟器。测试图位于 `.cache/android/camera-qr.png`，指向本机回环地址。保持 18337 端口空闲，等待系统启动完成再执行 `npm run test:android-scan`。
