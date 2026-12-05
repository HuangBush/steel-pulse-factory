# STEEL PULSE 第三轮界面与 Boss 实机优化

## 任务要求

### 用户原始 QUERY
> 1. boss 时机图要优化一下。
> 2. 机库改造界面 UI要更新。
> 3. 每一关的门要优化下
> 4. 任务暂停的界面也需要优化
> 5. 存档界面也需要优化

### 明确调整
- 2026-12-06（本轮追加）：用户要求「继续推进 Boss 写实化改造」+「顺手把机库改造的主角图更新下」，并附机库界面截图（主角预览为程序化粗糙绘制，武器名称还压在机体上）。

### 需求清单
- r1（must / content_quality）：优化 4 个 Boss 的实机绘制（判定用户所说「时机图」为「实机图」的谐音笔误，延续上一轮“Boss 实机仍是简化结构”的待办），向设定图复杂度靠拢。
- r2（must / content_quality）：更新「机库 · 改造与装备」界面 UI，提升信息层级与观感。
- r3（must / content_quality）：优化每关的出口门（EXIT 传送门）视觉。
- r4（must / content_quality）：优化「任务暂停」界面 UI。
- r5（must / content_quality）：优化「存档」界面 UI。
- r6（must / delivery）：保持单文件、双击即玩、零外部依赖（图片仅内嵌）。
- r7（must）：不修改玩法数值、关卡平衡与操作手感。
- r8（must / content_quality）：四个 Boss 继续写实化：用金属渐变、明暗分层、接触阴影、边缘高光、发射光替换平涂色块，提升体积感。
- r9（must / content_quality）：机库左侧主角预览改用内嵌的 BOLT-7 设定图立绘（ART_PACK.bolt7），不再用粗糙的程序化机甲图与压在机体上的武器文字。

## 环境理解
- 游戏本体：`D:/coding/Iron-Impulse/steel-pulse-factory.html`，单文件 Canvas 2D，960×540 逻辑分辨率，当前 1.47MB。
- 上一轮已完成：首页二版、角色档案并入设定集、14 张立绘内嵌（ART_PACK，已裁掉 AI 水印）。
- Boss 绘制：`drawBossPress / drawBossCore / drawBossHive / drawBossWarden`，均为简化几何体 + 少量光效。
- 出口门：`drawExit()`，仅一条青色椭圆 + EXIT 文字。
- 机库：`#charScreen`（dockLeft 机甲画布 + dockStats、slotRow 装备槽、attrList 属性加点、invList 背包）。
- 存档：`#saveScreen` + `renderSave()`。
- 暂停：`#pauseScreen`，8 个按钮平铺一行。
- 校验手段：Playwright + 本地 chromium（`C:/Users/linF/AppData/Local/ms-playwright/chromium-1208`），可对任意界面截图核对；先前无头 Chromium 直连截图会超时，已改用 Playwright 驱动。

## 规划及进度

### 当前计划
- [x] 通读现有 Boss / 门 / 机库 / 暂停 / 存档代码与样式，确定改造点
- [x] Boss 四台按部件重写（履带轮组与引擎舱、熎心渐变与环甲、巢体三段与节肢、重甲躯干与臂炮），新增 softGlow 径向渐变光晕替换硬边光盘
- [x] 出口门重做（门柱与警示条、顶梁、能量幕与上升条纹、门框双重描边、状态灯条、距离自适应亮度与「进入」提示）
- [x] 暂停界面重做（卡片式面板、关卡/耐久/得分/武器/装备/废料/等级六项摘要、主次按钮分区）
- [x] 存档界面重做（2×2 槽位卡片、AUTO/MANUAL 徽标、关卡名/等级/得分/废料、时间/武器数/装备数、保存覆盖/读取/删除）
- [x] 机库界面重做（等级与经验芯片 + 经验条、六项属性条形化、槽位紧凑化、右侧新增携带武器芯片）
- [x] 浏览器逐屏截图核对 + 全流程回归
- [x] 更新文档与交付

### 未解决项与下一步
- [x] 机库主角预览换成设定图立绘（带扫描线/标签，保留无图时的画布兵底）
- [x] Boss 写实化：新增金属渐变与阴影辅助函数，四台重新士化
- [x] 截图核对 Boss 与机库，全流程回归后交付

## 关键证据及证据分析
- Boss 实机（Playwright 截图，设定集实机视图）：`preview/boss-press.png`、`boss-core.png`、`boss-hive.png`、`boss-warden.png`。相比上一轮：PRESS 增加双履带链节与挡泥板警示条、立柱液压缸、桁架斜撑、液压软管、六边形炉镜引擎舱；CORE 换成径向渐变熎心 + 环甲块 + 六片环甲 + 环绕碎片（去掉了硬边光盘）；HIVE 改为头部装甲穹顶 + 胸节 + 膨大腹部 + 三对膝关节节肢 + 背部棘刺 + 卵囊光晕；WARDEN 加大头部与肩甲、胸甲分层与缝隙灯、双腿分节加膝甲、护盾接前臂、上臂接臂炮。
- 出口门：`preview/door-far.png`（距离远、「出口·前方」）与 `preview/door-near.png`（靠近后能量幕变亮、显示「出口·进入」与箭头）。
- 三个界面：`preview/fin-pause.png`、`fin-save.png`、`fin-char.png`。
- 流程回归（check3.js）：开始→移动射击→暂停→机库→返回→存档→写入/删除→返回→设定集→恢复→暂停→返回标题，全程 `NO ERRORS`；机库 5 槽/6 属性条（宽度 45%–59%）/3 武器芯片、无溢出；存档 4 卡片、写入后显示「第 1 关 · 熔炉入口 / Lv.1 / 得分 / 废料」与「时间/3 武器/0 装备」，删除后回到空槽；暂停摘要 6 项且关卡名与难度正确。
- 设定集回归（check.js）：14 卡片、Boss 筛选 4、逐张详情与实机绘制正常、无控制台报错。
- `node --check` 通过；单文件 1.50MB，仍零外部依赖。

## 工具使用与问题反馈
- Playwright 截图/校验脚本：`C:/Users/linF/AppData/Local/Temp/sp_shot/`（`bosshot.js` 四 Boss、`uishot.js` 三界面、`check3.js` 全流程）。
- 问题 1：替换 drawExit 时误删了相邻的 `drawClearGate`（Boss 关传送门），导致 `drawClearGate is not defined` 白屏；已从 `.bak7` 恢复函数并验证。教训：按函数名区间替换前先确认区间内只有目标函数。
- 问题 2：退出到标题时 `player = null`，但 `nearBench` / `drawMines` 仍直接读 `player.x`，抛 TypeError（历史遗留问题）；已加空引用保护，回归无报错。
- 为在游戏内给出口门拍照，曾临时注入 `window.__SP.tp()` 调试钩子；截图后已完全移除并重新校验（`DEBUG-HOOK`/`__SP` 均为 0）。

## 中间产物与文档
- 游戏本体：`D:/coding/Iron-Impulse/steel-pulse-factory.html`
- 备份：`steel-pulse-factory.html.bak3`
- 预览图目录：`D:/coding/Iron-Impulse/preview/`