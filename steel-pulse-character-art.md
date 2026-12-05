# STEEL PULSE 角色形象素材制作

## 任务要求

### 用户原始 QUERY
> 正在只做游戏，需要你做几个游戏任务形象，你根据当前这个项目做几个人物形象，先做成素材，然后再放到项目中，第一步你先看游戏有哪些人物需要做，再做出素材给我看，

### 明确调整
- 2026-12-05：用户中止画图路线，原话「游戏还是你直接做，不用画图了」。改为直接在游戏内用 Canvas 程序化绘制实现角色形象展示，不再产出/接入位图素材。

### 需求清单
- r1（must / content_quality）：先盘点当前游戏里需要制作形象的角色，明确名单与用途。
- r2（must / content_quality）：在游戏内直接以 Canvas 程序化绘制展示角色形象（含已生成的 14 张设定图的形象特征），不引入位图资源。
- r3（must / delivery）：形象能在游戏界面实际打开、切换查看，并保持单文件双击可玩。
- r4（ideal / content_quality）：展示面板与现有 UI 风格一致，不破坏原有玩法与布局。
- r5（must）：不修改玩法数值与关卡平衡。

## 环境理解
- 游戏本体：`D:/coding/Iron-Impulse/steel-pulse-factory.html`，单文件 Canvas 2D，960×540 逻辑分辨率，程序化绘制、零位图依赖。
- 美术基调：深蓝钢铁工业 + 青色能量核心；主题配色见 `THEMES`，敌人多为深蓝壳体 + 红/橙/黄/紫单眼灯光。
- 角色体系（已核对代码与 `steel-pulse-docs/GAMEPLAY.md`）：
  - 主角：BOLT-7 小机器人（`drawPlayer` / `drawDockMech`）。
  - 敌人 9 种：哨兵 sentry、无人机 drone、炮台 turret、自爆机 bomber、护盾兵 shield、炮艇 gunship、狙击机 sniper、酸液虫 spitter、环绕机 orbiter。
  - 精英变体 3 种词条：狂暴（红）、护盾（蓝）、分裂（紫），为同型放大版，不单独建形象。
  - Boss 4 个：TITAN-PRESS 破碎机（第 5 关）、FORGE-CORE 核心熔炉（第 10 关）、THE HIVE 蜂巢母体（第 15 关）、THE WARDEN 熔炉守卫者（第 20 关）。
- 现有路线图曾把“像素美术资源包”列为不做（担心破坏零依赖）；本次按用户明确要求先产素材，是否合入项目由后续步骤决定。

## 规划及进度

### 当前计划
- [x] 盘点角色名单与现有美术设定
- [x] 首批角色设定图：主角 BOLT-7 + 3 个代表性敌人 + 4 个 Boss（8 张）
- [x] 逐张核验画面并交付
- [x] 用户确认：补齐剩余 6 个敌人（无人机、炮台、自爆机、炮艇、环绕机、酸液虫）
- [x] 用户确认合入方式：外置 assets 目录（不改单文件加载逻辑，界面按需加载）
- [x] 第二批 6 个敌人设定图（无人机/炮台/自爆机/炮艇/环绕机/酸液虫），已逐张核验
- [x] 改为游戏内直接实现：新增“角色档案”面板，用 Canvas 复用实机绘制函数放大展示 14 个单位，零位图
- [x] 标题页 / 暂停页入口与返回接线完成
- [x] 语法检查（node --check）与 Node 桩探针逐角色验证完成

### 未解决项与下一步
- 无头 Chromium 截图在本机连续超时，已改用 Node 模拟 DOM + Canvas 验证：14 个条目全部渲染、无异常、每个角色均有绘制调用。
- 未做真实浏览器目视：建议用户双击 HTML 实际看一眼排版与角色比例。
- 早前生成的 14 张 PNG 仍保留在 `.image_gen/steel-pulse-characters/`，未合入项目，也不作为依赖。

## 关键证据及证据分析
- 首批产出（8 张，均已打开核验）：`bolt7-20261205222212703.png`、`sentry-20261205222212703.png`、`shield-20261205222212704.png`、`sniper-20261205222212704.png`、`boss-press-20261205222212704.png`、`boss-core-20261205222212705.png`、`boss-hive-20261205222212705.png`、`boss-warden-20261205222212706.png`，均在 `D:/coding/Iron-Impulse/.image_gen/steel-pulse-characters/`。
- 画面核验结论：深蓝钢铁 + 各角色对应灯光（主角青、哨兵红、护盾青、狙击黄、破碎橙红、熔炉橙黄、蜂巢绿、守卫暗红）与 `THEMES` 一致；全部无文字、无 UI、全身居中，可直接作为设定图使用。
- 第二批产出（6 张，均已打开核验）：`drone-20261205222843962.png`、`turret-20261205222843963.png`、`bomber-20261205222843963.png`、`gunship-20261205222843964.png`、`orbiter-20261205222843964.png`、`spitter-20261205222843964.png`，同目录。核验结论：形态与游戏设定一致（悬浮双旋翼无人机、三脚炮台、球形红色脉冲自爆机、宽体炮艇、紫环球核环绕机、绿色酸液甲虫），无文字。
- 角色名单来源：`steel-pulse-factory.html` 的 `drawEnemies` 分支（sentry/drone/turret/bomber/shield/gunship/sniper/spitter/orbiter）、`makeBoss` 的 press/core/hive/warden、`drawPlayer`。
- 配色来源：`THEMES` 表（foundry/cool/teal/scrap/boss1/slag/reactor/dark/steel/core/hive）。
- 主角外观：青蓝机体、圆形头盔 + 横向青色面罩、胸口青色核心、金色腰带线、背包、短腿厚靴、头顶小天线。
- 实机改动（`steel-pulse-factory.html`）：新增 `codexScreen` 面板、`.codex*` 样式、`CODEX` 14 条数据、`drawCodexFigure` / `renderCodex`，入口为标题页「角色档案」与暂停页「角色档案」，`screens` 注册 codex，`render()` 中按 `activePanel==='codex'` 重绘。
- 验证证据（Node 桩探针）：items=14、errs=[]、逐角色 fill 增量 [19,4,4,4,3,5,5,4,3,2,18,9,8,17]；infoLen=306；count=“单位档案 1/14”；`node --check` 通过。

## 工具使用与问题反馈
- 生图使用 `baidu-image-gen`（脚本 `submit.py` / `poll.py`），输出 PNG。

## 中间产物与文档
- 计划输出目录：`D:/coding/Iron-Impulse/.image_gen/steel-pulse-characters/`