<p align="center">
  <img src="src/art/full.svg" width="76" height="76" alt="棋牌小馆图标">
</p>
<h1 align="center">棋牌小馆 · QipaiClub</h1>
<p align="center">四川麻将 · 炸金花 · 德州扑克 · 聚会骰盅</p>
<p align="center">
  <a href="https://github.com/DongMuqing/QipaiClub/releases/latest"><strong>下载最新版本</strong></a> &nbsp;·&nbsp;
  <a href="#运行界面">运行界面</a> &nbsp;·&nbsp;
  <a href="docs/guide.md">玩家指南</a> &nbsp;·&nbsp;
  <a href="#技术实现">技术实现</a> &nbsp;·&nbsp;
  <a href="docs/development.md">构建与测试</a>
</p>

棋牌小馆是一款用 React 和 TypeScript 编写的跨平台棋牌游戏。一个人可以离线练牌，也可以让不同厂商的模型同桌对战。朋友聚在一起时，一台设备开房，其他人用手机扫码或打开邀请链接就能入座。想玩骰子时，每人可以摇自己的骰盅，任意一人开盅，全桌一起看结果。

[![棋牌小馆游戏大厅，三张卡片分别进入四川麻将、炸金花和德州扑克，下方可创建或加入局域网房间](docs/screenshots/lobby.webp)](docs/screenshots/lobby.webp)

## 下载与运行

三个平台都包含四川麻将、炸金花、德州扑克和局域网骰盅。Android 应用还提供离线骰盅、摇动感应和振动反馈。单机无需注册，也无需配置 API 密钥。

| v3.4.0 下载 | 如何运行 | 可直接开房 |
| --- | --- | :---: |
| [Windows x64 · EXE](https://github.com/DongMuqing/QipaiClub/releases/download/v3.4.0/QipaiClub-v3.4.0-windows-x64.exe) | 在 Windows 10 / 11 上双击运行，需要 [WebView2 运行时](https://developer.microsoft.com/microsoft-edge/webview2/) 和 .NET Framework 4.8 | 可以 |
| [Android · APK](https://github.com/DongMuqing/QipaiClub/releases/download/v3.4.0/QipaiClub-v3.4.0-android.apk) | Android 8.0 及以上，安装后打开。建议保持系统 WebView 更新 | 可以 |
| [浏览器 · 单文件 HTML](https://github.com/DongMuqing/QipaiClub/releases/download/v3.4.0/QipaiClub-v3.4.0-web.html) | 下载后用现代浏览器打开，可离线单机或加入已有房间 | 需本地服务 |
| [完整包 · ZIP](https://github.com/DongMuqing/QipaiClub/releases/download/v3.4.0/QipaiClub-v3.4.0-bundle.zip) | 含以上三个文件、本地网页服务和第三方许可。解压后运行 `node server.mjs --portable`，Windows 也可双击 `启动本地网页版.cmd` | 可以 |

网页服务需要 [Node.js](https://nodejs.org/)，推荐 22 或 24。默认访问 <http://127.0.0.1:5173/>，使用期间请保留服务窗口。Windows 程序未签署发布者证书，首次打开可能出现系统提示。可从 [版本页](https://github.com/DongMuqing/QipaiClub/releases/tag/v3.4.0) 下载 [SHA-256 校验清单](https://github.com/DongMuqing/QipaiClub/releases/download/v3.4.0/SHA256SUMS.txt) 核对文件。

## 运行界面

以下截图来自实际对局和房间设置。点击图片可查看大图。

| AI 供应商 · 按分类选择 | 同站多模型 · 不同厂商同桌 |
| :---: | :---: |
| [![按厂商、本地服务和决策模型选择服务](docs/screenshots/providers.webp)](docs/screenshots/providers.webp) | [![麻将桌上的三个对手分别显示 xAI、DeepSeek 和 Claude 头像](docs/screenshots/ai-table.webp)](docs/screenshots/ai-table.webp) |

| 真人席位 · 显示 AI 人数 | 摇骰子 · 设置人数上限 | 模型厂商 · 支持搜索 |
| :---: | :---: | :---: |
| [![选择真人席位时查看真人与 AI 的配比](docs/screenshots/picker-seats.webp)](docs/screenshots/picker-seats.webp) | [![选择骰盅房人数上限](docs/screenshots/picker-count.webp)](docs/screenshots/picker-count.webp) | [![通过搜索或图标选择模型厂商](docs/screenshots/picker-brand.webp)](docs/screenshots/picker-brand.webp) |

| Android 大厅 | 公开摇骰 · 自动统计 | 盖盅摇骰 · 开盅查看 |
| :---: | :---: | :---: |
| [![手机大厅的聚会骰盅入口](docs/screenshots/android-lobby.webp)](docs/screenshots/android-lobby.webp) | [![安卓骰盘和一至六点的数量统计](docs/screenshots/dice-open.webp)](docs/screenshots/dice-open.webp) | [![开盅前隐藏点数和统计](docs/screenshots/dice-covered.webp)](docs/screenshots/dice-covered.webp) |

| 99 颗 · 小屏只看统计 | 局域网 · 各自摇骰 | 全桌开盅 · 九人共 891 颗 |
| :---: | :---: | :---: |
| [![手机上显示 99 颗骰子的数量和总点数](docs/screenshots/dice-99.webp)](docs/screenshots/dice-99.webp) | [![摇骰子房间中已摇和待摇的玩家](docs/screenshots/dice-room.webp)](docs/screenshots/dice-room.webp) | [![全桌开盅后各玩家的六种点数统计](docs/screenshots/dice-total.webp)](docs/screenshots/dice-total.webp) |

| 四川麻将 · 四家同时换三张 | 局域网 · 自选人数、盲注与局数 |
| :---: | :---: |
| [![四川麻将换牌时三张同花色手牌被选中](docs/screenshots/mahjong.webp)](docs/screenshots/mahjong.webp) | [![创建九人德州房间，设置六个真人席位及连续十二局](docs/screenshots/room.webp)](docs/screenshots/room.webp) |
| **炸金花 · 八人桌看牌** | **德州扑克 · 九人桌翻牌** |
| [![八人炸金花牌桌](docs/screenshots/three-card.webp)](docs/screenshots/three-card.webp) | [![德州扑克九人桌和三张公共牌](docs/screenshots/holdem.webp)](docs/screenshots/holdem.webp) |

| 手机浏览器大厅 | Android 扫码入房 | 连打结束与本场总分 |
| :---: | :---: | :---: |
| [![竖屏手机大厅](docs/screenshots/phone-lobby.webp)](docs/screenshots/phone-lobby.webp) | [![安卓应用中的扫码入房和识别截图入口](docs/screenshots/android-join.webp)](docs/screenshots/android-join.webp) | [![三局连打后按盈亏排序，显示双方底牌](docs/screenshots/series.webp)](docs/screenshots/series.webp) |

<details>
<summary>查看更多界面 · Android 横屏、20 颗骰子、桌上表情和九人摊牌</summary>

[![横屏骰盅同时展示 20 颗骰子与统计](docs/screenshots/dice-wide.webp)](docs/screenshots/dice-wide.webp)

[![Android 横屏打麻将，切换方向后保留选牌](docs/screenshots/android-table.webp)](docs/screenshots/android-table.webp)

[![横屏麻将桌上的八种表情](docs/screenshots/reactions.webp)](docs/screenshots/reactions.webp)

[![九人德州结算时展示各家手牌与得分](docs/screenshots/showdown.webp)](docs/screenshots/showdown.webp)

</details>

## 选一桌开始

| 玩法 | 总人数 | 开局选项 | 对局特点 |
| --- | :---: | --- | --- |
| 四川麻将 | 4 | 四种模式、底豆、1～30 番封顶、换三张、自摸计分、呼叫转移和流局结算 | 四家同时换牌、同时定缺，支持一炮多响、抢杠胡、查大叫 |
| 炸金花 | 2～8 | 人数、底豆，默认 5 人 | 闷牌、看牌、加注、指定对手比牌 |
| 德州扑克 | 2～9 | 人数、小盲、大盲，默认 6 人 | 无限注，支持全下、主池、边池和无人跟注部分退回 |
| 摇骰子 | 2～9 | 局域网真人房，每人 1～99 颗，默认 5 颗 | 每人可私看自己的骰子，任意玩家可全桌开盅，按点数逐家汇总 |

在大厅点 **麻将玩法表** 可以比较血战到底、血流成河、经典川麻和自摸专场。扑克结算时所有玩家亮出底牌，包括已弃牌的玩家。弃牌者不参与分池。

单机每人起始 **10,000 豆**，麻将与两种扑克共用本机余额。牌桌上的「记分牌」显示各家得分，大厅的「豆子账本」保留最近 100 笔收支。豆子仅供游戏记分，余量不足时会免费补充，无法充值、提现或兑换。

### 聚会骰盅

**和朋友一起摇**　点「创建房间 → 摇骰子」，设置人数上限、每人骰子数和局数。至少两人准备好即可开始。每人每局摇一次，点「看我的」只查看自己的点数。任何人点「全桌开盅」都会公开逐家统计和总计，未摇的自动补摇，空位不计入。房主点「开始下一局」继续，无需每局重新准备。

**一台手机玩**　打开 Android 大厅的「聚会骰盅」，选 **1～99 颗**，可公开摇骰或盖盅摇骰。骰盘放不下时只显示颗数、总点数和 1～6 点各有几颗。

两种模式都可以点击立即摇骰。在 Android 应用中**短促地来回摇一下**就会掷骰，持续摇动只触发一次。骰盅不消耗豆子。[查看玩法与设备支持](docs/guide.md#聚会骰盅)

### 和朋友联机

1. 连接同一可信局域网。房主点「创建房间」，选择玩法、人数和连续局数。麻将与扑克还能设置真人席位和初始豆子。三人想打六人德州时，选 6 人桌和 3 个真人席位，其余由本地 AI 补齐。
2. 朋友用 Android 端「加入房间 → 扫码入房」，也可识别截图或打开邀请链接。至少两位真人入座，客席准备后由房主开局。真人席位列表中，绿色圆点表示真人，米色圆点表示本地 AI。
3. 每场可设 **1～999 局**，默认 4 局。整场只准备一次。麻将与扑克局间保留 12 秒查看结算。房主可以暂停、继续或立即发牌。打完约定局数后查看本场排名。

房主设备负责发牌和判定，需保持前台和网络连接。房间通过局域网明文 HTTP 通信，请勿将房间端口开放到公网。[查看掉线恢复与连接排查](docs/guide.md#局域网连接)

### 和 AI 对战

1. 在「AI 供应商」中选服务，或点「自定义供应商」填写自己的 API 地址。目录参考 [Magpie](https://github.com/yetone/magpie)，包括 **34 个厂商及套餐、9 个本地服务、5 个决策模型**。可按地区、套餐和协议切换请求格式。
2. 填写 Token，点「获取模型」或手填模型 ID。确认对战头像，分配座位，点「测试连接」和「保存」。使用 xAI / Grok 时请选账号实际可用的文本模型。
3. 想用同一个服务安排多种对手，在已保存的配置旁点「同站模型」。游戏从模型 ID 和列表中的厂商字段识别 **28 家模型厂商**。服务使用别名时，可以手动指定头像。每个配置可以独立分座。

[查看协议、认证头、纯数字模式和常见报错](docs/guide.md#配置外部模型)。不同账户可用的模型和接口可能不同，协议测试使用本机模拟服务。

外部服务仅用于单机，调用可能计费。每次请求只包含对应座位能看到的牌局信息和合法选项。浏览器在当前标签页会话中保存 Token，Windows 和 Android 可选择用系统提供的加密机制记住密钥。局域网补位和托管使用本地 AI。

## 技术实现

三端共用一套 React 19 界面和 TypeScript 规则代码。[构建脚本](scripts/build.mjs) 用 esbuild 将脚本、样式和 SVG 内嵌进一份 HTML。Windows 和 Android 把同一份页面装入应用，分别提供本地存储、网络请求和开房能力。

```mermaid
flowchart TD
    UI[React 大厅与牌桌] --> Solo[单机对局]
    UI --> Room[局域网房主 RoomCore]
    Solo --> Rules[麻将与扑克规则引擎]
    Room --> Rules
    Solo --> AI[本地 AI 或外部模型]
    Room --> Local[本地 AI 补位与托管]
    Room --> View[按座位隐藏未公开的牌]
    View --> Bridge[Node.js / Windows / Android 房间服务]
    Bridge --> Guest[其他设备定期获取牌局更新]
```

| 模块 | 实现要点 |
| --- | --- |
| [四川麻将](src/game/engine.ts) · [算番](src/game/scoring.ts) | `legalMoves` 枚举合法操作，`step` 推进对局。换牌与定缺按座位收集选择。算番时回溯拆分顺子、刻子与对子，并单独判断七对。 |
| [扑克](src/poker/engine.ts) · [牌型](src/poker/cards.ts) | 炸金花比较三张牌型，德州从可用牌中选最佳五张。结算按投入分层，分别计算每个底池的参与资格和分配额。 |
| [麻将 AI](src/game/bot.ts) · [扑克 AI](src/poker/bot.ts) · [模型适配](src/ai/client.ts) | 本地麻将 AI 缓存各花色的拆牌结果，评估向听数和有效进张。外部模型从合法动作中选编号，超时或返回无效值时由本地 AI 接手。 |
| [服务目录](src/ai/catalog.ts) · [协议适配](src/ai/wire.ts) | 根据厂商、地区和协议组合地址、认证头和请求体，兼容 Chat Completions、Responses、Messages、Gemini、System One 和 Perplexity Decisions。厂商头像随应用打包。 |
| [聚会骰盅](src/dice) · [安卓传感器](android/DiceMotion.java) | 加速度传感器识别来回摇动的两次加速，Canvas 绘制旋转和弹跳。房主为入座玩家分别生成点数，开盅前按座位发送个人结果，开盅后同步六种点数的数量与总点数。 |
| [房间](src/lan/core.ts) · [通信](src/lan/transport.ts) | 房主校验操作，按座位旋转视角并隐藏暗牌和牌堆。房间更新序号与行动轮次分开记录，发送表情不改变出牌权。 |
| [存档](src/store.ts) · [外观](src/art/Images.tsx) | 使用本地存储保存设置和进度，用 IndexedDB 管理自选图片。联机只同步头像编号。 |
| [Windows](desktop) · [Android](android) | Windows 使用 WinForms 和 WebView2，Android 使用 Java 和系统 WebView。可选的密钥存储分别采用 DPAPI 和 Android Keystore 配合 AES-GCM。 |

## 从源码运行

安装 Git 和 Node.js 22 或 24，在终端执行以下命令。

```sh
git clone https://github.com/DongMuqing/QipaiClub.git
cd QipaiClub
npm ci
npm run dev
```

浏览器访问 <http://127.0.0.1:5173/>。修改代码后刷新页面即可重新构建。`npm run verify` 执行类型检查、规则测试并生成 `dist/index.html`。`npm start` 启动构建好的网页。

- `npm run desktop` 在 Windows x64 上构建单文件 EXE。
- `npm run android` 使用 JDK 和 Android SDK 36 生成并签名 APK。
- `npm run package` 生成各平台文件、完整 ZIP 和 SHA-256 清单。

详见[开发环境、打包和测试指南](docs/development.md)。第三方组件的许可声明随网页和完整包提供。提交问题时请附平台、版本、操作步骤和现象，隐去 Token、邀请链接及私人地址。
