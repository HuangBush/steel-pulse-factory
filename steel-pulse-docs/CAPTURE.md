# 《钢铁脉冲》宣传片流水线

> 用 AI 全自动完成「录屏 → 配音 → 配字 → 成片」的一条命令流水线。
> 工具目录：`tools/capture/`，产物默认落在 `.tmp/capture/`（已被 .gitignore 排除）。

---

## 1. 为什么不用 OBS / ShareX / Xbox Game Bar

选型标准只有一条：**AI 能不能精确控制它**。

| 方案 | AI 可控性 | 实测结论 |
| --- | --- | --- |
| Xbox Game Bar（Win+Alt+R） | ✗ 完全不可控 | 只能人工按键，AI 无法保证在正确时刻开录/停录 |
| ShareX | △ 依赖 GUI | 录制动作仍要人工触发，AI 只能事后剪 |
| OBS + obs-websocket | △ 能控，但要先装 OBS + 插件 + 配场景 | 能启停录制，但要额外维护一个重型软件和它的配置 |
| **Playwright + ffmpeg（本方案）** | ✓ **全命令行，AI 直接驱动** | 剧本化、可复现、可批量重出 |

关键差别：传统录屏器录的是「屏幕像素」，任何窗口盖在前面就废了（本项目实测直接录到了桌面端登录界面）；本方案录的是**游戏页面自己渲染出来的帧**，与窗口是否被遮挡无关。

---

## 2. 流水线结构

```text
tools/capture/sample.json          ← 剧本：旁白台词 + 按键时间轴（唯一需要人改的文件）
        │
        ├─ tts.py     → edge-tts 合成中文旁白 mp3（逐行，带实测时长）
        │
        ├─ rec.js     → Playwright 真实驱动游戏
        │               ├─ CDP Page.startScreencast  收帧（实测 59.8fps @1600×900）
        │               ├─ 页内补丁：WebAudio 主输出 → MediaStream → MediaRecorder（纯游戏原声）
        │               ├─ 页内补丁：DOM 字幕覆盖层（画在 #stage 内，与画布同源不糊）
        │               └─ 闪光标记：录制前打一帧纯白，用于事后精确定位时间轴
        │
        └─ make.js    → ffmpeg 编码 + 定位同步点 + 混流（游戏原声 + 旁白）+ 自检抽帧
                        └─ 输出 steel-pulse-30s.mp4（1920×1080 / 60fps / AAC）
```

### 几个关键设计

- **画面来源**：绕过 Playwright 内建 `recordVideo`（源码里把帧率硬顶在 25fps），直接用 CDP `Page.startScreencast` 自己收帧。带窗模式实测 **59.8fps**（页面 rAF 60.7fps）；无头模式因为没有 GPU 只有 18fps，所以默认走带窗。
- **声音来源**：不采系统「立体声混音」（本机没有该设备），改为注入页内补丁，把 WebAudio 主输出额外分流到 `MediaStreamDestination`，用 `MediaRecorder` 录成 opus。录到的是**纯游戏原声**，没有系统提示音。
- **音画对齐**：录制前插一帧纯白闪光，事后按亮度峰值在视频里定位它，把「墙钟时间」换算成「视频时间轴」，旁白与原声都按它对齐，误差在一帧以内。
- **字幕**：不烧录，而是作为 DOM 覆盖层画在 `#stage` 里，和画布同源、跟随缩放，字号描边完全可控，且字幕出现时间直接由旁白实测时长算出。

---

## 3. 环境依赖

| 依赖 | 用途 | 安装 |
| --- | --- | --- |
| Node.js + 全局 playwright | 驱动浏览器、收帧 | `npm i -g playwright && npx playwright install chromium` |
| ffmpeg / ffprobe | 编码、混流、抽帧 | `winget install Gyan.FFmpeg`（完整版，含 libx264 + gdigrab） |
| Python + edge-tts | 中文语音合成 | `pip install edge-tts` |

> 注意：机器上若装有剪映等软件自带的 ffmpeg，`lib.js` 会先校验候选二进制是否同时具备 `libx264` 与 `gdigrab`，不满足就自动跳过，避免踩「Unrecognized option 'crf'」的坑。
> 若 pip 报代理错误，多半是环境变量里有个没启动的代理（`HTTP_PROXY=127.0.0.1:7890`），清掉即可，脚本内部已自动清空代理变量。

---

## 4. 怎么用

```bash
# 出片（默认带窗 60fps）
node tools/capture/make.js tools/capture/sample.json

# 指定输出目录 / 端口
node tools/capture/make.js tools/capture/sample.json --out .tmp/capture --port 8731

# 无头模式（不弹窗口，但帧率只有 18fps，不建议用于成片）
node tools/capture/make.js tools/capture/sample.json --headless
```

产物：

```text
.tmp/capture/sample/
├─ steel-pulse-30s.mp4   ← 成片
├─ raw.mp4               ← 未裁切的原始画面
├─ gameaudio.webm        ← 游戏原声
├─ voice/                ← 逐行旁白 mp3
├─ frames/               ← 逐帧 jpg（可用来重出片，不用重新录）
└─ check_*.png           ← 自检抽帧
```

---

## 5. 剧本格式（tools/capture/sample.json）

```jsonc
{
  "window":  { "w": 1600, "h": 900 },      // 浏览器客户区尺寸；越大越清晰，但帧率会掉
  "output":  { "width": 1920, "height": 1080, "file": "xxx.mp4" },
  "voice":   { "name": "zh-CN-YunxiNeural", "rate": "+6%" },
  "narration": [                           // 旁白：t 是「视频时间轴」秒数
    { "id": "n1", "t": 0.3, "text": "《钢铁脉冲》……" }
  ],
  "timeline": {
    "duration": 30,
    "actions": [                           // 全部相对「页面就绪」时刻
      { "t": 0.0, "type": "mouse", "x": 0.62, "y": 0.78 },
      { "t": 0.5, "type": "clickSel", "sel": "#diffRow .diff[data-d=\"casual\"]" },
      { "t": 1.6, "type": "key", "key": "Enter", "mode": "press" },
      { "t": 2.2, "type": "key", "key": "KeyD", "mode": "down" },
      { "t": 4.2, "type": "key", "key": "KeyD", "mode": "up" }
    ]
  }
}
```

动作类型：

| type | 说明 | 参数 |
| --- | --- | --- |
| `key` | 键盘 | `key`（`KeyA`/`Space`/`Enter`…）、`mode`：`press`/`down`/`up` |
| `mouse` | 移动准星 | `x`/`y` 为画布内比例（0~1） |
| `click` | 点击画布 | `x`/`y` 比例 |
| `clickSel` | 点 DOM 元素 | `sel` 为 CSS 选择器（如难度按钮） |
| `sub` / `clearSub` | 手动字幕 | `text`（一般不用写，字幕由旁白自动生成） |

> 字幕不需要手写：`make.js` 会按每行旁白的**实测时长**自动生成显示区间，保证字幕和语音严格对齐。

---

## 6. 已知限制

- **带窗模式会弹出浏览器窗口**并占用约 30 秒。录制的是页面自身帧，所以窗口被别的程序盖住也不影响画面；但如果**焦点被抢走**，游戏会触发自身的「窗口失焦自动暂停」，脚本里的看门狗会自动按 P 恢复（画面里可能一闪而过暂停界面）。
- **窗口尺寸越大越清晰、帧率越低**。实测 1600×900 客户区 = 59.8fps；无头模式因为软件渲染只有 18fps。
- **游戏原声不含系统音**（麦克风、通知声），这是设计如此。
- **AI 打的是「能打的操作」，不是高手操作**：默认瞄准点偏低（敌人在地面高度），配休闲难度，实测能稳定击杀并推进；想要更激进的镜头需要调 `sample.json` 的瞄准与走位。
- **帧文件占空间**：30 秒约 1800 张 jpg（~200MB），落在 `.tmp/` 下，不进仓库；不需要重出片时可以删掉。
- 本流水线和游戏本体完全解耦，不改动 `steel-pulse-factory.html`，不影响「单文件、零外部依赖」的交付承诺。
