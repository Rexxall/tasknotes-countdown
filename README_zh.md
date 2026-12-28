<p align="right"><a href="README.md">English</a> · <a href="README.ja.md">日本語</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/hero-zh-dark.png">
  <img src="assets/readme/hero-zh-light.png" width="100%" alt="TaskNotes Countdown：剩几天谁都会算，难的是还来得及吗？翻页数字显示还剩 04 天，下面是最近的截止卡片：Graduate application - Tokyo，还剩 4 天，时间已过 88%，每天 1.5 小时。">
</picture>

<p align="center">给每个步骤填上估时，再告诉它你每天能投入几小时。它把所有截止剩下的活加在一起，告诉你今天先做什么，并指出第一件排不下的步骤。</p>

<p align="center"><a href="https://community.obsidian.md/plugins/tasknotes-countdown"><b>在 Obsidian 里安装</b></a> · <a href="https://rexxall.github.io/tasknotes-countdown/">看它怎么用</a></p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/readme/demo-zh-dark.svg">
  <img src="assets/readme/demo-zh-light.svg" width="100%" alt="TaskNotes Countdown 三步：“今天”把所有截止排在一起，告诉你先做哪件，并标出会差 13 小时的那件；最近的截止：还剩几天、时间已过多少、每天要几小时；未来 7 天和 30 天按顺序排好。">
</picture>

## 三步上手

1. 在“设置 → 第三方插件 → 浏览”里搜索 **TaskNotes Countdown**，安装并启用。
2. 点左侧功能区的沙漏，再点 **用示例任务试试**（或运行命令“创建示例任务”）。只要笔记有日期就有倒计时：几条虚构笔记会建在 `Countdown sample/`，并在倒计时 Base 里打开。
3. 装上 [TaskNotes](https://github.com/callumalpass/tasknotes) 4 或更新版本才有工时计划：把每个步骤设为截止任务的子任务（`projects` 指向它），再填上预估用时。

**需要：** Obsidian <!-- DOCS-SYNC:START min -->1.12.2<!-- DOCS-SYNC:END --> 或更新，并打开核心插件 **Bases**，电脑和手机都能用；侧栏列表、状态栏和计划需要 TaskNotes 4 或更新版本。**免费：** 不用注册，不联网，从不改动任务。

## 其余内容

<details>
<summary><b>让你的 AI agent 调用</b></summary>

[`skills/tasknotes-countdown/`](skills/tasknotes-countdown/) 说明了 agent 可以调用的命令和读写的文件格式。
把这个文件夹复制到 Claude Code 的 `~/.claude/skills/` 或 Codex 的 `~/.codex/skills/`。
在 Obsidian 桌面版的「设置 → 通用」中启用命令行界面。

</details>

<details>
<summary><b>遇到问题？</b></summary>

遇到问题？没装 TaskNotes、TaskNotes 没启用或版本低于 4 时，侧栏会直接说明，并给出解决的按钮；它需要什么，见下面的“怎么读 TaskNotes 的数据”。其他问题请点 **设置 → TaskNotes Countdown** 最下面的“报告问题”，或者自己[填问题表单](https://github.com/Rexxall/tasknotes-countdown/issues/new?template=bug.yml)。点击按钮后，表单会自动填入插件和 Obsidian 的版本号、操作系统名称。如果已安装 TaskNotes，还会填入它的版本号。请补充复现步骤。

</details>

<details>
<summary><b>全部功能</b></summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/countdown-dark.png">
  <img src="docs/screenshots/countdown-light.png" width="100%" alt="倒计时 Base 视图和旁边的“最近截止”侧栏，最上面都是“今天”。">
</picture>

- **今天，把所有截止放在一起排。** 侧栏和倒计时视图的最上面：今天先做哪件、做多久（按截止时间从早到晚，精确到几点：10 点截止的排在 18 点截止的前面），以及第一件排不下的活差几小时。一行字写着要让全部截止都按时，每天需要几小时，和你每天能投入的时间对比。每个截止单看节奏都没问题，合起来却超过一天的时间，在这里能看出来。每一行都写着还富余几小时，或者差几小时。今天排不到的，左边写它最晚哪天要做完；在等别人的步骤排在后面，标“催”。今天已经在这些截止上记录的时间，会从今天的时间里扣掉；缓冲天数只让计划提前；过了真正截止时间的活标“已过期”，不会算作按时，也不会拖累其他还来得及的活。两个截止共用的步骤只算一次，按其中较早、还来得及的那个截止排。面板开着时，哪个数字变了就更新，没变就不动。不挪动、不改期：每次打开都按你的估时重新算。有现在就能做、而且填了估时的活，“今天”才会出现；在等别人的步骤不算。
- **先后顺序和重复任务。** 在 TaskNotes 里设了依赖（blocked by，前一个做完才能开始）的活排在前一个后面；前一个今天做得完，它今天才分到时间，否则写“先等：……”。前一个没估时或在等别人时，不写余多少小时，写“看前一步”。重复任务只算上次做完之后记录的时间，倒数的是下一次，不是已经做完的那一次。
- **还剩多少活、每天要做多久。** 最近的截止下面写着还剩几步、几小时、每天要几小时。剩下几小时按各步骤估时相加；打开设置“截止任务自己的估时更大时按它算”后，截止任务自己的估时更大时以它为准，多出的部分显示为“还没拆成步骤的部分”。超过你说的每天可用时间，会变橙色并标“很紧”。
- **每一步最晚哪天开始。** 还没出现“今天”时，最近的截止下面列出没做完的步骤，每一步都有最晚开始日：它的截止日，减去缓冲天数，再减去剩下的活要用的天数。今天该开始的、早该开始的，都会标出来。出现“今天”后，卡片不再重复“今天”里已列出的步骤，其余的（比如没估时的步骤）照旧列在卡片上。
- **在等别人的事。** 标成等待的步骤（上下文、标签或状态，默认 `waiting`），比如等房东回复，单独列出来，并写着已经等了几天，知道该催谁。
- **时间过去了多少。** 一条细进度条，从开始（计划日期，或任务创建那天）到截止：“时间已过 71%”。
- **提前完成。** 最近三天完成的截止会在侧栏留一会儿：“提前 3 天”“当天完成”或“晚 2 天”。
- **分享成图片。** 最近截止上的分享按钮（或命令“把最近的截止生成分享图”）用你主题的颜色画一张 3:4 卡片并复制，可以直接发聊天或发帖。剪贴板不收图片的地方（比如手机）会改存成附件。
- **不用打开也看得到。** 最近的截止显示在状态栏。在日记模板里放一个 `tasknotes-countdown` 代码块，每篇日记都会显示最近几项。
- **Bases 的倒计时视图。** 在任意 `.base` 里把视图切成“倒计时”。最近的截止放大显示并附计划；子任务收进它的截止里；其余按已过期、等别人、今天、7 天内、30 天内、以后分组。Base 自己的“分组”设置会保留。
- **侧栏里的最近截止。** 点左侧功能区的沙漏或运行命令“打开最近截止”。可以只看 `exam`、`deadline` 这样的标签；子任务跟着它的截止一起显示。列表到了上限，会写还有几件，点一下打开倒计时 Base。
- **两种外观。** “标准”跟着你的主题走。“手账”把面板铺在纸上，标题换成衬线体，小标题拉开字距，侧栏还带一个图号；按钮仍用主题的强调色。打开“数字用衬线”，倒计时大数字改用衬线斜体。
- **只读，不会弄丢东西。** 插件从不改动任务，除了设置不存任何东西。点一下就打开任务笔记。
- **跟着 TaskNotes 的设置走。** 完成状态、默认状态、归档标签、任务标签或属性、改过名的字段，都从 TaskNotes 的设置里读。
- **启动不拖慢。** Obsidian 启动时什么都不读。等 TaskNotes 说缓存好了读一次，之后每次改动再读一次，所有视图共用这一份。

</details>

<details>
<summary><b>上手细节</b></summary>

1. 安装并启用 TaskNotes（4 或更新版本），打开核心插件 **Bases**。
2. 运行“新建或打开倒计时视图”。它会在 TaskNotes 放视图的文件夹（默认 `TaskNotes/Views`）里写一个 `Countdown.base` 并打开。已有的文件只会打开，不会覆盖。
3. 也可以在任何已有的 Base 里加一个“倒计时”视图。视图选项：日期属性、状态属性、几天内算临近、是否显示已完成。

**子任务怎么认。** 一个任务的 `projects` 链接到某个截止任务的笔记，它就是这个截止的一步，这也是 TaskNotes 记录子任务的方式。在 TaskNotes 里给步骤填预估用时，就能算出小时数和开始日；不填也能看到步骤和倒计时。填了估时的步骤算一件活；它里面更早到期的步骤会单独列一行，并从它的估时里扣掉。互相链接成一圈的任务，各自当作单独的截止列出来。

**放进日记：**

````markdown
```tasknotes-countdown
limit: 3
tags: exam, deadline
```
````

两行都可以不写；不写时用侧栏的标签，显示三项。

</details>

<details>
<summary><b>设置</b></summary>

| 设置 | 默认 | 说明 |
|---|---|---|
| 只看这些标签 | 空（全部任务） | 只影响侧栏。用逗号分隔；嵌套标签也算（`exam` 能匹配 `exam/toefl`）。 |
| 侧栏显示几件 | 6 | |
| 几天内标为紧急 | 3 | 更近的截止变橙色。Bases 视图有自己的选项。 |
| 在状态栏显示最近的截止日 | 开 | 点它打开侧栏。 |
| 数字用衬线 | 关 | 倒计时大数字用衬线斜体。 |
| 外观 | 标准 | “手账”：纸张底色、衬线标题、拉开字距的小标题、图号。 |
| 每天能投入几小时 | 3 | 用来排“今天”、算每天要做多久和开始日。 |
| 留出缓冲天数 | 1 | 每一步按提前这么多天完成来排。 |
| “等别人”标记 | `waiting` | 表示“在等别人”的上下文、标签或状态。 |
| 截止任务自己的估时更大时按它算 | 关 | 开：截止任务自己的估时比各步骤加起来多时，把差额加上，卡片和“今天”上的小时数会变多。 |

</details>

<details>
<summary><b>隐私和插件会碰什么</b></summary>

不发任何网络请求，什么都不离开你的库。插件只在你要求时写三种文件：运行那条命令时写 `Countdown.base`；确认“创建示例任务”后，在 `Countdown sample/` 写几条虚构笔记（都标 `sample: true`，不覆盖已有文件）；剪贴板不收图片时存一张分享图。

**剪贴板：** 只写不读，而且只在你点分享时写。

设置里的“报告问题”会在浏览器里打开 GitHub 的问题表单，链接中仅包含插件和 Obsidian 的版本号、操作系统名称，以及 TaskNotes 的版本号（仅限已安装时）。

</details>

<details>
<summary><b>怎么读 TaskNotes 的数据</b></summary>

侧栏、状态栏、笔记代码块和计划用的是 [TaskNotes 运行时 API](https://github.com/callumalpass/tasknotes/blob/main/docs/javascript-api.md)（`apiVersion` 1）：`tasks.list`（每次改动调用一次，所有视图共用）、`catalog.statuses`、`settings.snapshot`，以及任务和生命周期事件。子任务链接用 Obsidian 的链接解析。先检查版本和能力，TaskNotes 没装、没开或太旧时给出提示，而不是报错，并附一个按钮去安装或启用它；面板正显示这条提示时，启用后几秒内就会接上（没开面板时，一分钟内接上）。Bases 视图通过 Bases 自己读笔记属性，所以 TaskNotes 关掉时倒计时照样能用；计划和等待列表需要 TaskNotes。

</details>

<details>
<summary><b>语言和主题</b></summary>

英文、中文、日文，跟着 Obsidian 的语言切换。颜色、圆角和间距都取自你主题的变量；浅色深色都能用，分享图也用你主题的颜色。

</details>

<details>
<summary><b>开发和核验发布文件</b></summary>

```bash
npm install
npm run build   # 样式 + 类型检查 + 打包
npm test        # 日期、计划、开始日、等待、时间进度、提前完成、卡片文字、标签、笔记代码块、初始 Base、示例任务、今天的排法、依赖、重复任务、用替身 Obsidian 跑的面板
npm run lint    # Obsidian 社区目录规则，有警告就失败
```

只装了 TaskNotes 和本插件的演示库，任务是编的，日期相对今天生成：

```bash
tools/demo/reset.sh            # 从零重建 ~/Obsidian/TaskNotes-Countdown-Demo
tools/demo/open.sh --lang zh   # 用单独的 Obsidian 实例打开（en、zh 或 ja）
tools/demo/shots.sh docs/screenshots
```

README 顶部的配图（`assets/readme/hero-*.png`）和演示动画（`assets/readme/demo-*.svg`）由仓库外的脚本生成，本仓库里没有重建它们的脚本。

`reset.sh` 第一次运行时从 GitHub release 下载 TaskNotes 4.16.1，只会删除带 `.tnc-demo` 标记的文件夹。

发布文件由 GitHub Actions 按版本标签构建，并附构建来源证明。核验下载的文件：

```bash
gh attestation verify main.js --owner Rexxall
```

更新记录见 [CHANGELOG.md](CHANGELOG.md)。

</details>

[MIT 许可证](LICENSE)
