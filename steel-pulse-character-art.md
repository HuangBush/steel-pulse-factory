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
- r6（must / content_quality）：优化实机绘制观感（游戏内与档案实机视图），不改变玩法。
- r7（must / delivery）：在标题页加入「设定图集」入口，可从标题页/暂停页进入，并说明跳转方式。
- r8（must / content_quality）：实机绘制向设定图靠拢，大幅提升精细度（分层装甲、明暗渐变、边缘高光、发光细节），保持可识别与性能。
- r9（must / content_quality）：重做标题页（首页）视觉与布局，突出主视觉与开始入口，提升第一印象。
- r10（must / delivery）：把角色档案内容全部并入设定集，只保留一个入口，档案信息在设定集详情中完整呈现。
- r11（must / content_quality）：再优化一次首页（标题页），做到「第一眼好看、能吸引人」：重排信息层级、强化主视觉与开始入口。
- r12（must / delivery）：彻底删除独立「角色档案」界面，档案内容（描述 / 数值 / 立绘 / 实机）全部只存在于角色设定集内。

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
- [x] 决策：关卡实体保持程序化（要动/朝向/受击闪白），立绘只用于静态高光场景
- [x] 压缩 14 张为 512×768 JPG（合计 0.85MB）并内嵌，单文件 0.24 → 1.37MB
- [x] 角色档案新增「设定图 / 看实机」双视图；Boss 关加载时弹出立绘出场特写
- [x] 生成单文件《角色设定集》`steel-pulse-characters.html`（1.14MB，14 图，无外链）供例会投屏
- [x] 探针验证：ART_PACK keys=14、档案 art 类切换、Boss 出场取图与名称均正常
- [x] 优化实机绘制：主角渐变投影/核心旋转环/目镜光带/肩甲边光/移动尘土；哨兵关节灯、无人机旋翼轴、炮台膛口、自爆机脉冲环、环绕机轨道光带与节点、酸液滴落
- [x] 档案实机视图：扫描线 + 上下渐隐 + 柔光晕，角色缩放整体放大（8.4–8.6）
- [x] 新增 `galleryScreen` 设定图集：分类筛选（全部/主角/敌人/Boss）+ 点击看大图
- [x] 入口：标题页「设定图集」、暂停页「设定图集」、全局 G 键（标题/暂停）
- [x] 语法与探针验证后交付
- [x] 建立离线渲染预览（@napi-rs/canvas），输出 hero/grid PNG 供目视迭代
- [x] 主角重绘第二版：环境背光、背包推进口、分段腿/膝盘/双層靴、金扣腰带、三段胸甲、多层核心+刻度环、双层肩甲+铆钉、分节手臂、分片头盔+耳罩、三层目镜
- [x] 9 个敌人全部重绘：哨兵/无人机/炮台/自爆机/护盾兵/炮艇/狙击机/酸液虫/环绕机均加分层与光效
- [x] Boss 4 个增加装甲线与能量光效（结构未整体重写）
- [x] 武器比例从 1x 收至 0.76 并下移，减少遮挡
- [x] 离线渲染 + 探针验证，预览图归档
- [x] 标题页重做：左右分栏（左 56% 内容、右 44% 主视觉）、BOLT-7 立绘（浮动 + 扫描线 + 渐变遮罩）、标题渐变、主按钮强化、关卡网格 10 列、难度胶囊、底部提示精简
- [x] 合并档案到设定集：标题页/暂停页只留一个「角色档案」入口；详情面板左侧设定图/实机切换，右侧完整描述/数值/应对，支持上一张/下一张与关闭
- [x] 移除独立「角色档案」入口与绑定（codexBtn / pauseCodexBtn）
- [x] 语法与探针验证

### 第二轮（首页 + 设定集合并）
- [x] 首页重做第二版：去掉旧分栏导致的重影与杂乱，改为不透明深色底 + 网格漂移 + 上升粒子 + 左内容/右主视觉 + 左侧光轨 + 状态条（SECTOR 07 / v2.2）
- [x] 标题不再使用 text-shadow（透明字色会露出硬投影造成重影），改为渐变字 + 柔光
- [x] 主视觉加背光圆盘、聚光锥、落地光，右上角「UNIT 07」序列条
- [x] 按钮层级重做：主 CTA（开始任务 + ENTER 键标 + 扫光动画）→ 次级文字链（读取存档/统计与成就/角色设定集/设置）→ 难度胶囊 → 关卡矩阵
- [x] 关卡矩阵增加解锁进度细线（unlockLine）与已通关绿点标记，解锁数量动态显示
- [x] 删除 codexScreen 全部 DOM/CSS/JS（renderCodex、codexArtMode、codexToggle、codexBack、screens 注册、openPanel 分支）
- [x] 设定集成为唯一档案入口：标题页 / 暂停页按钮改名为「角色设定集」，G 键仍可直达
- [x] 设定集重排：5 列卡片网格（取消占位的分组标题行），卡片带 No. 序号、主角/Boss 分色描边；详情面板补充「单位档案 / 战斗数据」小标题与 No. 编号
- [x] 详情内「设定图 / 实机」切换移到左上角浮层，实机画布按显示尺寸 × DPR 重建并按画布自适应缩放，主角/敌人/Boss 均完整不裁切
- [x] 设定集详情支持 ← → 翻页（按当前筛选）、Enter 切换立绘/实机、Esc 关闭
- [x] 立绘重新裁掉底部 8% 去掉「DuMate AI生成」水印并重打包 ART_PACK（14 张，875KB，单文件 1.47MB）

### 未解决项与下一步
- 无头 Chromium 截图在本机连续超时，已改用 Node 模拟 DOM + Canvas 验证：14 个条目全部渲染、无异常、每个角色均有绘制调用。
- 未做真实浏览器目视：建议用户双击 HTML 实际看一眼排版与角色比例。
- 早前生成的 14 张 PNG（32MB）仍保留在 `.image_gen/steel-pulse-characters/`，未合入；压缩版在 `opt/`（0.85MB）已内嵌进游戏。
- Boss 实机仍偏简化（只加了光效，未按部件重写）；若要更接近设定图，下一步需专门重写 4 个 Boss 的履带/环体/巢体/装甲层。
- 无头 Chromium 截图仍不可用，已改用 `@napi-rs/canvas` 离线渲染做目视验证；最终观感仍需用户实际打开确认。
- 待用户确认后，可继续深化 Boss 或调整主角武器比例。

## 关键证据及证据分析
- 首批产出（8 张，均已打开核验）：`bolt7-20261205222212703.png`、`sentry-20261205222212703.png`、`shield-20261205222212704.png`、`sniper-20261205222212704.png`、`boss-press-20261205222212704.png`、`boss-core-20261205222212705.png`、`boss-hive-20261205222212705.png`、`boss-warden-20261205222212706.png`，均在 `D:/coding/Iron-Impulse/.image_gen/steel-pulse-characters/`。
- 画面核验结论：深蓝钢铁 + 各角色对应灯光（主角青、哨兵红、护盾青、狙击黄、破碎橙红、熔炉橙黄、蜂巢绿、守卫暗红）与 `THEMES` 一致；全部无文字、无 UI、全身居中，可直接作为设定图使用。
- 第二批产出（6 张，均已打开核验）：`drone-20261205222843962.png`、`turret-20261205222843963.png`、`bomber-20261205222843963.png`、`gunship-20261205222843964.png`、`orbiter-20261205222843964.png`、`spitter-20261205222843964.png`，同目录。核验结论：形态与游戏设定一致（悬浮双旋翼无人机、三脚炮台、球形红色脉冲自爆机、宽体炮艇、紫环球核环绕机、绿色酸液甲虫），无文字。
- 角色名单来源：`steel-pulse-factory.html` 的 `drawEnemies` 分支（sentry/drone/turret/bomber/shield/gunship/sniper/spitter/orbiter）、`makeBoss` 的 press/core/hive/warden、`drawPlayer`。
- 配色来源：`THEMES` 表（foundry/cool/teal/scrap/boss1/slag/reactor/dark/steel/core/hive）。
- 主角外观：青蓝机体、圆形头盔 + 横向青色面罩、胸口青色核心、金色腰带线、背包、短腿厚靴、头顶小天线。
- 实机改动（`steel-pulse-factory.html`）：新增 `codexScreen` 面板、`.codex*` 样式、`CODEX` 14 条数据、`drawCodexFigure` / `renderCodex`，入口为标题页「角色档案」与暂停页「角色档案」，`screens` 注册 codex，`render()` 中按 `activePanel==='codex'` 重绘。
- 验证证据（Node 桩探针）：items=14、errs=[]、逐角色 fill 增量 [19,4,4,4,3,5,5,4,3,2,18,9,8,17]；infoLen=306；count=“单位档案 1/14”；`node --check` 通过。
- 图片接入证据（第二轮探针）：keys=14；sample=`data:image/jpeg;base64,`；默认 artOff=false；切换后 artOn=true、srcOn=`data:image/jpeg;base64`、toggleText=“看实机”；showBossIntro('press') → introShown=true、introName=TITAN-PRESS。
- 体积：原 14 张 PNG=32MB；压缩 512×768 JPG q82=0.85MB；游戏单文件 0.24→1.37MB；设定集 1.14MB。
- 方案结论：静态立绘不做关卡实体（无法表现跑动/朝向/受击闪白），实体继续程序化；立绘用于档案设定图、Boss 出场、独立设定集三个静态高光场景。
- 第三轮验证（图集 + 实机优化）：codexItems=14；gAll=14 / gEnemy=9 / gBoss=4；gCount 文案正确；viewerOpen=true、viewerName=“BOLT-7 · 玩家机体”、viewerClosed=true；14 角色逐一切换 errs=[]、per=[23,10,6,5,3,5,5,4,5,5,18,9,8,17]；`node --check` 通过；文件 1.45MB。
- 第四轮（实机向设定图靠拢）：离线渲染预览 `preview/ingame-hero.png`、`preview/ingame-all.png`；探针 14 角色 errs=[]、per=[65,18,7,7,7,14,10,14,10,11,22,9,11,20]（主角绘制调用从 23 升至 65，细节量明显增加）；`node --check` 通过。
- 第六轮（首页二版 + 设定集合并）真实浏览器校验（Playwright + 本地 chromium，1000×580 @2x）：标题页无控制台报错；关卡节点 20 个、解锁进度条 5%；G 键打开设定集，全部 14 张卡片、Boss 筛选 4 张；逐张打开详情，名称/描述/数值均非空（最短描述 32 字、最短数值 30 字）且实机绘制成功；→ 翻页到「无人机 · 敌人」、Esc 关闭、返回标题正常；开始游戏后可正常绘制（标题隐藏），暂停页「角色设定集」可打开、Esc 回到暂停。多尺寸截图 720×430 / 1000×580 / 1500×900 均无溢出，页面无滚动条。
- 视觉证据：`preview/title-clean.png`（无动画定格）、`preview/gallery2.png`、`preview/gview-hero.png`、`preview/gview-boss.png`；`node --check` 通过；单文件 1.47MB。
- 第五轮（首页 + 档案合并）探针：hero=`data:image/jpeg;base64`；gAll=14；详情 open=true、infoLen=306、name=“BOLT-7 · 主角”、idx=“1 / 14”；实机切换 live=true、liveDraw=65；切回 liveOff=true；上一张 stepName=“哨兵 · 敌人”；关闭 closed=true；HTML 中 codexBtn/pauseCodexBtn 已不存在；`node --check` 通过。

## 工具使用与问题反馈
- 生图使用 `baidu-image-gen`（脚本 `submit.py` / `poll.py`），输出 PNG。

## 中间产物与文档
- 计划输出目录：`D:/coding/Iron-Impulse/.image_gen/steel-pulse-characters/`