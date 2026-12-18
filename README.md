# EggBuddy 🥚

EggBuddy 是你的 Windows 游戏搭子。打不过 Boss、看不懂装备词条，或者刚打出一波神操作？按 **Ctrl + Alt + S** 截图，问问它下一步怎么打，也听听它的神回复。

[在 B 站看视频](https://www.bilibili.com/video/BV1ukUezpERs/) · [完整使用手册](GUIDE.md)

## 快速启动

适用于 **Windows x64**。当前版本的窗口和安装包显示为 **Gembody**。

### 方式一 · 交给 Codex，边玩边存对话

1. 登录 Codex 桌面版，新建一个专门聊游戏的项目，比如「我的游戏搭子」。
2. 在这个项目里，把下面这段话发给 Codex。

   > 请帮我在当前项目里下载并启动 https://github.com/Dunkirk-AI/EggBuddy.git 。先检查 Node.js（22.12 或更高版本）和 .NET Framework 4.x，再进入源码目录运行 `npm ci` 和 `npm start`。启动后，带我把桌宠连接到当前 Codex 项目。

3. 点击桌宠，展开大窗，打开 **设置 → Agent → 连接 Codex 项目**。选中刚建的项目，点 **保存并连接**，再点 **新对话** 开始聊。

连接后，你和桌宠的对话以及发出的截图都会保存在这个 Codex 项目里。下次打开同一条对话，就能接着聊。之前的本地记录不会自动导入。

### 方式二 · 手动启动

准备好 Node.js 22.12+ 和 .NET Framework 4.x。下载并解压[源码 ZIP](https://github.com/Dunkirk-AI/EggBuddy/archive/refs/heads/main.zip)，在含有 `package.json` 的目录打开 PowerShell，依次执行以下命令。

```powershell
npm ci
npm start
```

以后在同一目录运行 `npm start` 即可。默认直接使用本机已登录的 Codex，对话记录保存在本机。想存到 Codex 项目，按方式一的第 3 步连接。也可以在 **设置 → API** 选择 DeepSeek 或自定义接口，填好配置后点 **保存并使用**。要问截图，请选支持图片的模型。

## 试试第一句

把桌宠拖到游戏所在的屏幕，按 **Ctrl + Alt + S**，输入「这两件装备我该选哪件？先别剧透后面的剧情」，按 **Enter** 发送。用 **Ctrl + Alt + Q** 可以随时打开或收起对话框。

> 截图会包含桌宠所在的整个屏幕，发送前请检查其他窗口里的隐私信息。Codex 默认可在沙箱允许的范围内读取本机文件和进程，可在 **设置 → Agent** 关闭「Codex 本机只读权限」。

[表情素材来源](STICKERS.md) · [代码与素材说明](GUIDE.md#来源)
