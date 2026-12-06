# 《钢铁脉冲》宣传片流水线

> 两条出片轨道：
> - **轨道 A（AI 全自动）**：`tools/capture/` 一条命令跑完「录屏 → 配音 → 配字 → 成片」，用于批量出样片。
> - **轨道 B（人玩 + AI 后期）**：用户用 **OBS Studio** 亲自操作游戏录原始素材，AI 负责精剪、配音、字幕、混音、成片。**实机操作素材走这条。**
>
> 工具目录：`tools/capture/`，产物默认落在 `.tmp/capture/`（已被 .gitignore 排除）。

---

## 1. 两条轨道怎么选

| | 轨道 A：AI 全自动 | 轨道 B：OBS 人录（实机素材） |
| --- | --- | --- |
| 谁操作游戏 | AI（Playwright 脚本） | **用户本人** |
| 操作水平 | 「能打的操作」：休闲难度、瞄准点偏低 | 真人水平，镜头和节奏都可控 |
| 画面来源 | 页面自身渲染帧（CDP screencast，实测 59.8fps） | OBS 显示器采集（DXGI 桌面复制，1920×1080@60） |
| 声音来源 | 页内 WebAudio 分流，只含游戏原声 | OBS WASAPI 桌面音频（含系统音）+ 麦克风轨 |
| 适合 | 宣传样片、批量短片、需要可复现脚本 | **正式宣传片、实机演示、Boss 关混剪** |

选型时排除过的方案：

| 方案 | 排除原因 |
| --- | --- |
| Xbox Game Bar（Win+Alt+R） | 音频不可靠、30 分钟上限、无法脚本化 |
| 剪映（已装 `D:\Apps\jianying`） | 导出带剪辑取舍，链路不可复现 |
| ShareX | 录制动作仍要人工触发，配置分散 |
| ffmpeg gdigrab 直录 | 录到的是「屏幕像素」，任何窗口盖在前面就废了（实测直接录到桌面端登录界面） |

> 轨道 B 里 OBS 录的**也是屏幕像素**，但游戏用**全屏独占/无边框最大化**跑，OBS 窗口不盖在前面即可；实在需要切窗口，后期把那段裁掉。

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
| OBS Studio 32（仅轨道 B） | 实机录制画面 + 桌面音频 | `winget install OBSProject.OBSStudio`（已装：`C:\Program Files\obs-studio\`） |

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

## 6. 轨道 B：OBS 实机录制

### 6.1 一键配置（已装好，直接用）

OBS Studio 32.0.4 已安装在 `C:\Program Files\obs-studio\`。场景集合、配置文件、显示器采集、
桌面音频、麦克风、分辨率与帧率**全部由脚本预写**，用户不需要在 OBS 里点任何设置项：

```bash
cd D:\coding\Iron-Impulse

node tools/capture/obs-setup.js            # 写入配置
node tools/capture/obs-setup.js --launch   # 写入配置并启动 OBS
node tools/capture/obs-setup.js --dump     # 打印当前配置核对
```

脚本写的目标：

| 项 | 值 |
| --- | --- |
| 配置文件 / 场景集合 | `steel-pulse` |
| 场景 | `游戏`（内含「显示器采集」） |
| 画面源 | `monitor_capture`（OBS 32 的显示器采集源），自动枚举本机主显示器 DeviceID |
| 音频源 | `桌面音频`（WASAPI 回环，默认输出设备）+ `麦克风/Aux`（默认输入设备） |
| 画布 / 输出 | **1920×1080**（本机显示器原生分辨率，不缩放） |
| 帧率 | **60 fps** |
| 容器 / 编码 | MKV + x264 veryfast，24 Mbps，CRF 20 |
| 音频 | AAC 48 kHz 立体声 |
| 录像目录 | `.tmp/capture/obs/`（已 gitignore） |

> **分辨率说明**：本机显示器（Oray 虚拟显示）支持的最高模式就是 1920×1080，2560×1440 物理上不可达。
> 所以按「原生录制不缩放」的原则定为 1920×1080@60 —— 正好也是成片分辨率，全程零重采样。
> 游戏画布 960×540 在 1080p 下是 2× 整数缩放，像素最实。

### 6.2 录制步骤（用户操作）

1. 打开游戏页面，**无边框最大化或全屏**，确认画面铺满 1920×1080。
2. 启动 OBS（开始菜单 → OBS Studio）。标题栏应显示「配置文件: steel-pulse - 场景: steel-pulse」，
   预览区应能看到桌面画面，混音器里「桌面音频」「麦克风/Aux」两根电平条会随声音跳动。
3. 点右下角 **开始录制**（录制期间会切到游戏窗口）。
4. 正常游玩 / 展示。**每段素材单独录**，别把几关连在一起录，后期才好剪。
5. 回到 OBS 点 **停止录制**。文件在 `.tmp/capture/obs/` 下，名字是 `2026-12-06 17-49-31.mkv` 这种。
6. 把文件路径告诉 AI，由 AI 做精剪 / 配音 / 字幕 / 混音 / 出片。

> 切到 OBS 停录的那几秒会被录进画面，正常，后期裁掉即可。

### 6.3 踩过的坑（改配置前先看）

| 坑 | 现象 | 正确做法 |
| --- | --- | --- |
| **工作目录** | 直接跑 `obs64.exe` 报 `Failed to find locale/en-US.ini` 然后 exit -1 | 必须以 exe 所在目录为工作目录启动；从开始菜单启动天然满足 |
| **生效开关位置** | `global.ini` 改了没用 | 真正生效的是 `user.ini` 的 `[Basic]` 段：`Profile` / `ProfileDir` / `SceneCollection` / `SceneCollectionFile` |
| **OBS 退出时回写** | 脚本写完的配置被覆盖 | **先关 OBS 再写配置**；写完再启动 |
| **ini 重复段** | `user.ini` 里出现两个 `[General]`，`FirstRun=false` 不生效 | OBS 的 ini 解析「先匹配先赢」，必须写进第一个同名段（脚本已按行处理并去重） |
| **UTF-8 BOM** | 正则匹配段头失配 | OBS 写出的 ini 带 BOM，读写时要先剥再匹配、最后还原 |
| **源 ID 变了** | 显示器采集源在面板里显示红色、预览全黑 | OBS 32 的显示器采集源 id 是 **`monitor_capture`**，不是老版本的 `obs_output` |
| **配置格式变了** | 写了分辨率帧率却不生效（退回 1280×720@30） | OBS 32 用 `[Video]` / `[SimpleOutput]` / `[AdvOut]` 三段；老的 `[Output]`（`RecType=ffmpeg`、`FFMpeg*`）**不再被读取** |
| **视频参数成员** | 只写 `BaseCX/OutputCX/FPSInt` 不生效 | 必须**逐行**写完整成员表（`BaseCX`…`HdrNominalPeakLevel`），写成逗号串会被当成一个整体字符串而全部取默认值 |
| **崩溃弹窗** | 强杀 OBS 后下次启动弹「检测到 OBS Studio 崩溃」 | 选「以正常模式运行」；正常退出（关窗口）就不会有 |

### 6.4 已验证结果

- 实测录制 9.8 秒：`1920×1080 / 60fps / h264(x264) / AAC 48kHz 立体声 / matroska`，码率 23.8 Mbps，
  落在 `.tmp/capture/obs/`。
- 音频非静音（均值 −44.2 dB、峰值 −26.1 dB；测试时没在玩游戏所以偏低）。
- 抽帧目检：整屏 1920×1080 清晰，桌面与浏览器内的游戏画面都录进去了。
- OBS 日志无 `Source ID not found`、无 JSON 解析报错。

---

## 7. 轨道 B：后期合成（精剪 + 配音 + 字幕 + 成片）

OBS 只负责录原始素材，**出片由 `tools/capture/mux-vo.js` 做**。它把「实机素材 + TTS 旁白」合成一条成片，
并顺手做三件容易忘的事：**检查旁白压音、生成字幕、把片头 OBS 自录屏和片尾 Alt+Tab 裁掉**。

```bash
# 1) 先用 edge-tts 合成逐行旁白
python tools/capture/tts.py --script tools/capture/voiceover-obs.json --outdir .tmp/capture/voice-obs

# 2) 干跑：只算时间轴、检查压音、出字幕，不编码
node tools/capture/mux-vo.js --script tools/capture/voiceover-obs.json \
  --source ".tmp/capture/obs/2026-12-06 20-57-42.mkv" \
  --out    ".tmp/capture/obs/steel-pulse-vo.mp4" \
  --srt    ".tmp/capture/obs/steel-pulse-vo.srt" --dry

# 3) 正式出片
node tools/capture/mux-vo.js --script tools/capture/voiceover-obs.json \
  --source ".tmp/capture/obs/2026-12-06 20-57-42.mkv" \
  --out    ".tmp/capture/obs/steel-pulse-vo.mp4" \
  --srt    ".tmp/capture/obs/steel-pulse-vo.srt"
```

常用参数：

| 参数 | 默认 | 说明 |
| --- | --- | --- |
| `--segments` | 取剧本 JSON 的 `segments` | 多片段剪辑 `"起:止,起:止,..."`（源素材时间码，依次裁切拼接），用于短版 |
| `--head` | `1.6` | 剪掉片头秒数（OBS 自录屏入镜）；给了 `--segments` 就忽略 |
| `--tail` | `272.2` | 剪到第几秒（之后是 Alt+Tab / OBS 预览框 / 黑屏） |
| `--title` | `1.6:5.0` | 追加到结尾的片尾卡片段；传 `0` 表示不追加 |
| `--bgm` | 无 | BGM 文件（wav/mp3）；与旁白做 **sidechaincompress 侧链闪避**，人声一开口 BGM 自动压下去 |
| `--bgm-vol` | `0.20` | BGM 音量 |
| `--popups` | 无 | 节拍大字卡 `"起:时长:文字,起:时长:文字,..."`，居中大字，金/青交替 |
| `--endcard` | 无 | 片尾 CTA 烧字 `"第一行\|第二行\|第三行"`；自动从最后一段起始处开始显示 |
| `--bg` | `0.30` | 游戏原声音量（人声始终为 1.0） |
| `--voice-dir` | 按剧本名推导 | 逐行 mp3 目录 |
| `--dry` | — | 只做时间轴与压音检查，不调用 ffmpeg |

### 配套工具

| 工具 | 作用 |
| --- | --- |
| `tools/capture/bgm-gen.py` | **程序化合成 BGM**（numpy 生成波形，零版权风险）。132 BPM，段落结构按成片剪辑点对齐：intro → drop → drop2（合成台，最亮）→ drop → drop3（Boss，最重）→ build → outro |
| `tools/capture/voice-test.py` | 四个中文音色各出三句同一段口播，方便先试听再定人 |
| `tools/capture/voiceover-short.json` | 短视频剧本（音色 / 时间码 / 片段表 / 台词） |
| `tools/capture/voiceover-obs.json` | 长版剧本 |

```bash
# 生成 BGM
python tools/capture/bgm-gen.py --out .tmp/capture/bgm/hype.wav --duration 51.2

# 试听音色
python tools/capture/voice-test.py --outdir .tmp/capture/voice-test
```

### 两个成片

| 剧本 | 用途 | 成片 |
| --- | --- | --- |
| `voiceover-short.json` | **短视频主线**，51.4s / Passion 音色 +32% | `steel-pulse-short.mp4` |
| `voiceover-obs.json` | 长版，274.0s / 素材全貌 | `steel-pulse-vo.mp4` |

文案稿、逐句朗读版、片段对照表见 `steel-pulse-docs/VOICEOVER.md`。

> **时间码约定**：剧本 JSON 里 `narration[].t` 是**成片时间轴**秒数（已扣掉 `--head`）。
> 对回原始 mkv 用 `原文件时间 = t + head`。
> 脚本发现有压音会**直接报错、不编码**，先改时间码再跑。

### 配套文案

`steel-pulse-docs/VOICEOVER.md` 是这条成片的完整口播稿：时间轴对照表、逐句朗读稿、60 秒精简版、
混音与裁切要点、以及每个硬数字的出处核对表。改口播请先改它，再同步 `tools/capture/voiceover-obs.json`。

---

## 8. 已知限制

### 轨道 A（AI 全自动）

- **带窗模式会弹出浏览器窗口**并占用约 30 秒。录制的是页面自身帧，所以窗口被别的程序盖住也不影响画面；但如果**焦点被抢走**，游戏会触发自身的「窗口失焦自动暂停」，脚本里的看门狗会自动按 P 恢复（画面里可能一闪而过暂停界面）。
- **窗口尺寸越大越清晰、帧率越低**。实测 1600×900 客户区 = 59.8fps；无头模式因为软件渲染只有 18fps。
- **游戏原声不含系统音**（麦克风、通知声），这是设计如此。
- **AI 打的是「能打的操作」，不是高手操作**：默认瞄准点偏低（敌人在地面高度），配休闲难度，实测能稳定击杀并推进；想要更激进的镜头需要调 `sample.json` 的瞄准与走位。
- **帧文件占空间**：30 秒约 1800 张 jpg（~200MB），落在 `.tmp/` 下，不进仓库；不需要重出片时可以删掉。
- 本流水线和游戏本体完全解耦，不改动 `steel-pulse-factory.html`，不影响「单文件、零外部依赖」的交付承诺。

### 轨道 B（OBS 人录）

- **录的是屏幕像素**：OBS 窗口或其他程序盖在前面就会入镜。游戏请全屏/无边框最大化，录完切回 OBS 停录的那几秒后期裁掉。
- **本机屏幕只有 1920×1080**：2560×1440 不可达（显示器最高模式就是 1080p）。成片分辨率因此就是 1080p。
- **录的是整块显示器**，不是只录游戏窗口；后期靠裁剪或放大取景。
- **OBS 崩溃/强杀后会弹「上次非正常关闭」**，选「以正常模式运行」即可。
- 本机只有 Intel Iris Xe 核显，编码走 CPU（x264 veryfast）；1080p60 实测没问题，不要上 NVENC。
