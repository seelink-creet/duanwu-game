# 《端午接福龙舟赛》H5 小游戏

Vite + TypeScript + Canvas 实现的端午节竖屏轻小游戏。游戏主体由 Canvas 渲染，首页、HUD、结果页和海报预览使用 HTML/CSS。当前支持 `timed` 20 秒接福模式和 `endless` 无尽挑战模式。

## 运行方式

```bash
npm install
npm run dev
npm run build
```

常用检查：

```bash
npm test
npm run check
```

开发服务器默认监听 `0.0.0.0`，终端会显示本机可访问地址。GitHub Pages 子路径可通过 Vite base 配置：

```bash
VITE_BASE=/你的仓库名/ npm run build
```

默认 `base` 是 `./`，可直接用于静态子路径部署。

## 主要文件说明

- `src/main.ts`：页面状态、按钮、拖动输入、音频触发、游戏循环。
- `src/game/simulation.ts`：游戏模式、20 秒计时、LINK 字母收集、增益状态、无尽安康值、难度增长、掉落生成、角色/护盾碰撞、计分、倒计时事件。
- `src/game/renderer.ts`：Canvas 背景、道具、龙舟、角色动画、飘字和反馈绘制。
- `src/game/assets.ts`：图片加载、角色 sheet 加载和 sheet 失败后的双帧降级。
- `src/game/content.ts`：资源清单、分数配置、角色位置配置、音频清单。
- `src/game/audio.ts`：BGM、SFX、Voice 管理和语音 ducking。
- `src/game/storage.ts`：无尽模式分难度最高福气值、最长坚持时间和上次选择难度 localStorage 纪录。
- `src/game/poster.ts`：独立 Canvas 生成干净的福气签和无尽挑战图，并支持随机海报背景。
- `src/game/resultView.ts`：普通结果和彩蛋结果页标题、称号显示规则。
- `src/game/catalog.ts`：端午图鉴解锁状态、localStorage key 和图鉴内容。
- `src/game/analytics.ts`：LINK 彩蛋相关埋点事件的轻量 console 输出。
- `src/game/typography.ts`：毛笔字体族和结果页标题标点换行规则。
- `src/game/audio.test.ts`：BGM 循环策略测试，确保结果页 jingle 只播放一遍。
- `src/game/simulation.test.ts`：模式、计时、称号、掉落权重、碰撞、无尽难度和输入边界测试。

## 资源加载路径说明

资源全部来自项目根目录 `assets/`。代码使用 `new URL("../../assets/...", import.meta.url).href` 让 Vite 在构建时收集并重写路径，适配 `dist/` 和 GitHub Pages 子路径。

首页背景：`assets/04_backgrounds/home_bg.png`

游戏背景：`assets/04_backgrounds/game_bg.png`

结果页和海报背景：`assets/04_backgrounds/result_bg.png`

保存福气签 / 保存挑战图会从 `assets/04_backgrounds/result_bg_01.png` 到 `result_bg_04.png` 中等概率随机选择背景，并在控制台记录本次背景 key，方便调试。

船体使用 `assets/01_boat/dragon_back.png` 和 `assets/01_boat/dragon_front.png` 双层绘制。掉落物使用 `assets/03_items/frames/` 下的透明 PNG。旧版带底图保留在原目录，但游戏不会引用。

增益道具使用 `assets/03_items/buff/` 下的 `buff_x2.png`、`buff_x3.png`、`buff_speed.png`、`buff_hudun.png`。护盾显示使用 `assets/01_boat/hudun.png`，绘制在龙舟上方并跟随龙舟移动。

LINK 隐藏福字母使用 `assets/03_items/frames/link_letters/` 下的 `item_letter_l.png`、`item_letter_i.png`、`item_letter_n.png`、`item_letter_k.png`。它们不进入普通正向/负向权重池，而是由独立 LINK 生成节奏控制。

标题、结果页大标题、祝福语和称号使用 `assets/fonts/ma-shan-zheng.ttf`，字体授权文件保存在 `assets/fonts/ma-shan-zheng-OFL.txt`。结果页大标题会优先在标点符号后换行，并避免最后一行只剩 1-2 个字；保存海报时 Canvas 也会等待该字体加载后再绘制。

## 角色动画接入方式说明

角色只使用三个已抠图目录：

- `assets/02_characters/child_drummer/`
- `assets/02_characters/white_zongzi_row/`
- `assets/02_characters/green_zongzi_row/`

加载优先级：

1. `sprite-sheet/sheet.png`
2. `sprite-sheet/sheet.json`
3. 如果 sheet 解析失败，降级到 `frames/frame_001.png` 和 `frames/frame_002.png`

角色位置、缩放和动画频率都在 `src/game/content.ts` 的 `CHARACTER_CONFIGS` 中配置：

- `anchorX` / `anchorY`：角色在龙舟上的相对锚点
- `widthRatio`：角色相对船宽的显示比例
- `offsetX` / `offsetY`：像素级微调
- `collisionWidthRatio` / `collisionHeightRatio` / `collisionOffsetXRatio` / `collisionOffsetYRatio`：角色实际接取命中框
- `fps`：动画帧率，当前为 7fps
- `layer`：绘制顺序

Canvas 渲染关闭 `imageSmoothingEnabled`，保持像素风清晰。

道具只和角色命中框参与接取判定，龙舟船体本身不参与碰撞；道具可以从船身区域穿过。

## 音频接入方式说明

音频清单在 `src/game/content.ts` 的 `AUDIO_MANIFEST`。

- 首页：`home_bgm.mp3`，循环，音量 0.35
- 游戏：`game_bgm.m4a`，循环，音量 0.45
- 结果：`result_jingle.mp3`，一次性播放，音量 0.35
- 正向道具：随机 `catch_good_01.wav` / `catch_good_02.wav`
- 负向道具：`catch_bad.wav`
- 20 秒模式最后 3 秒：每秒 `countdown_tick.wav`，第 3 秒播放一次 `voice_countdown_3s.wav`
- 无尽模式：复用 `game_bgm.m4a`，不播放倒计时语音
- 结果语音：从 `voice/result/voice_result_01.wav` 到 `voice_result_11.wav` 随机播放
- LINK 集齐：`link_bonus.wav`，播放时短暂降低 BGM 音量

移动端自动播放限制下，所有音频会在用户第一次点击或触摸后初始化。声音开关会同时控制 BGM、SFX 和 Voice。

## LINK 隐藏福字母玩法

游戏顶部会显示一个小型 `L I N K` 收集栏。未点亮字母为灰金色半透明，接到对应字母后变为金色发光。

20 秒接福模式中，字母约在第 4 / 8 / 12 / 16 秒独立生成。每个字母 +20 福气值，集齐后额外 +88，触发结果页 LINK 彩蛋；保存图片仍生成普通福气签。

无尽挑战模式中，第一个字母约在 10 秒后出现，未集齐时每 10 到 15 秒生成一个当前缺失字母；漏接后会在 8 到 12 秒后补刷。每个字母 +20，集齐后额外 +188，并恢复 1 点安康值，安康值上限仍为 10。

无尽模式集齐后会进入 5 秒 `LINK 福气加成`：负面道具消散，期间不生成乌云和小病虫，正向道具生成频率约为普通状态的 2 倍。若此时叠加 X2 / X3 增益，会升级为 `福气爆发 X5`，最高只到 X5。场上最大掉落物数量限制为 34。加成结束后进入 15 秒冷却，再开始下一轮 LINK 收集。结果页会显示 LINK 福气加成次数；保存挑战图仍生成普通无尽挑战图。

## 增益道具

20 秒接福和无尽挑战都会掉落四种增益道具：

- `福气 X2`：5 秒内掉落生成频率 X2，不改变单个道具分值。
- `福气 X3`：5 秒内掉落生成频率 X3，优先级高于 X2，不做乘法叠加。
- `疾风接福`：10 秒内所有掉落物下落速度翻倍，龙舟横向移动灵敏度提升 15%。
- `艾草护盾`：5 秒内龙舟上方显示护盾，乌云和小病虫碰到护盾会消散，不扣血、不加分。

X2、X3、LINK Bonus 共用“当前掉落生成倍率”。X3 会覆盖 X2，LINK Bonus 与 X2 / X3 叠加时升级为 X5，X5 持续 5 秒并且不会继续叠加。speed 和 shield 可与所有生成倍率同时存在。游戏 HUD 会显示当前激活状态和剩余秒数。

## 无尽难度

点击 `无尽挑战` 后会先选择难度：`1` 到 `9` 和 `大师`。上次选择会保存在 localStorage，下一次打开默认沿用。

难度 1 到 9 初始安康值为 10；大师模式初始安康值和上限都是 1，未开护盾时撞到负面道具会立即结算。无尽模式开局会先掉落 2 到 3 个正向道具，第 3 秒后混入负面道具，第 6 秒后允许出现增益道具。

无尽难度会影响生成间隔、掉落速度、负面比例和结算分数倍率。分数倍率从难度 1 的 x1.0 到大师的 x2.0。最高纪录按难度分别保存，不会把大师模式和普通难度混在一起。

## 端午图鉴解锁

首页默认只显示 `20秒接福` 和 `无尽挑战` 等主要入口，新玩家不会看到 `端午图鉴`。

玩家完成任意一局游戏并进入结果页后，会写入 localStorage：

```text
duanwu_has_played_once = "true"
```

第一次完成游戏时，结果页会显示轻提示 `你已解锁端午图鉴`。之后从结果页返回首页，主按钮下方会显示低层级的 `端午图鉴` 入口。清除 localStorage 后，图鉴入口会重新隐藏。

## 已实现功能清单

- 首页背景、标题、副标题、玩法说明、20 秒接福和无尽挑战入口
- 20 秒游戏流程，倒计时结束后进入福气签结果页
- 无尽挑战流程，安康值 10/10 起步，负向道具命中角色扣 1 点安康，0 点后结算
- 无尽模式先选难度，支持 Lv.1 到 Lv.9 和大师模式；每 20 秒增加内部压力，速度、密度和负面比例受上限保护
- 无尽模式分难度保存最高福气值和最长坚持时间，刷新纪录显示“新纪录”
- 四种增益道具：福气 X2、福气 X3、疾风接福、艾草护盾
- LINK Bonus 与 X2 / X3 叠加升级为 X5，X5 不继续叠加
- LINK 隐藏福字母独立生成、点亮、加分、集齐 bonus、无尽回血、5 秒福气加成和多轮冷却
- LINK 彩蛋结果页福气雨动画和 `Link祝您 / 端午安康` 标题
- 端午图鉴完成一局后解锁，刷新后保持解锁状态，清除 localStorage 后恢复未解锁
- 保存福气签 / 保存挑战图随机使用四张结算背景
- 手机触摸拖动和桌面鼠标拖动
- 键盘左右方向键调试
- 龙舟由空船和三个角色 sheet 动画组合
- 道具随机掉落、正向/负向计分和掉落速度递增
- 基于角色命中框的接取检测，龙舟船体不参与计分
- 正负分飘字、接取像素反馈、最后 3 秒提示
- BGM、音效、开局语音、倒计时语音、结果语音
- 20 秒结果页分数、称号、随机祝福语，以及挑战无尽模式入口
- 无尽结果页显示本局福气值、坚持时间、历史最高纪录、无尽称号、随机祝福语，触发 LINK Bonus 后显示隐藏祝福标题和加成次数
- 再玩一次、返回首页、保存福气签/挑战图
- 生成干净 Canvas 福气签或无尽挑战图并下载/长按保存；即使触发 LINK 彩蛋或 LINK Bonus，保存图也保持普通福气签/挑战图样式
- Vitest 单元测试
- GitHub Pages 可配置构建路径

## 还需要手动检查的地方

- 微信内音频解锁和下载行为会受客户端限制，建议真机打开测试一次。
- 三名角色在船上的视觉位置已经写成配置，后续可按最终审美微调 `CHARACTER_CONFIGS`。
- 保存海报在微信内通常需要长按图片保存，桌面浏览器可直接下载。
