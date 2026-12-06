'use strict';
/**
 * 《钢铁脉冲》录屏环境 · OBS Studio 一键配置
 *
 * 目标：让用户「打开 OBS → 按开始录制 → 玩 → 停止」就能得到可直接进后期的素材，
 *       不需要在 OBS 里手动调任何参数。
 *
 * 做法：直接写 OBS 的场景集合 / 配置文件（都是纯文本与 JSON），OBS 启动时原样加载。
 *       字段名不是猜的，全部以 OBS 32.0.4 自己的输出 / 源码为准（见下方「实测要点」）。
 *
 * 用法：
 *   node tools/capture/obs-setup.js            写入配置（默认）
 *   node tools/capture/obs-setup.js --dump     打印当前配置
 *   node tools/capture/obs-setup.js --launch   写入配置并启动 OBS
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFileSync } = require('child_process');

const OBS_EXE_CANDIDATES = [
  // 优先用正式安装版（有开始菜单快捷方式），便携版作为兜底
  path.join(process.env.ProgramFiles || 'C:\\Program Files', 'obs-studio', 'bin', '64bit', 'obs64.exe'),
  path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'obs-studio', 'bin', '64bit', 'obs64.exe'),
  path.join(process.env.LOCALAPPDATA || '', 'Programs', 'obs-studio', 'bin', '64bit', 'obs64.exe'),
  path.join('D:\\Apps', 'obs-portable', 'bin', '64bit', 'obs64.exe')
];

/** 便携版用 <exe目录>\config，正式安装用 %APPDATA%\obs-studio */
function detectObs() {
  for (const exe of OBS_EXE_CANDIDATES) {
    if (!fs.existsSync(exe)) continue;
    const portable = /obs-portable/i.test(exe);
    const configDir = portable
      ? path.join(path.dirname(path.dirname(path.dirname(exe))), 'config')
      : path.join(process.env.APPDATA || '', 'obs-studio');
    return { exe, configDir, portable };
  }
  return null;
}

const OBS_DIR = (function () {
  const o = detectObs();
  return o ? o.configDir : path.join(process.env.APPDATA || '', 'obs-studio');
})();
const SCENE_COLLECTION = 'steel-pulse';
const PROFILE = 'steel-pulse';
const REC_DIR = path.join('D:\\coding', 'Iron-Impulse', '.tmp', 'capture', 'obs');

// 本机桌面原生分辨率（显示器最高只支持 1920x1080，2560x1440 不可达）
// 原生录制 = 不缩放，画质最好；成片直接就是 1080p，不需要二次重采样。
const VIDEO_W = 1920, VIDEO_H = 1080, FPS = 60;

/* ---------- 主显示器 DeviceID（OBS「显示器采集」必需） ---------- */
function detectDisplayId() {
  const helper = path.join(__dirname, 'obs-display.ps1');
  try {
    const out = execFileSync(
      'powershell',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', helper],
      { encoding: 'utf8', timeout: 20000 }
    ).trim();
    if (out) return out;
  } catch (e) {
    console.warn('  (显示器检测失败，回退到 \\\\.\\DISPLAY1：' + e.message.split('\n')[0] + ')');
  }
  return '\\\\.\\DISPLAY1';
}

/* ---------- 场景集合 JSON ---------- */
/**
 * 结构完全照抄 OBS 32 自己写出的格式（basic/scenes/*.json）：
 *   - 全局音频设备（桌面音频 / 麦克风）放在**顶层**，不在 sources 数组里；
 *   - 场景本身在 sources 数组，items 里只放画面源；
 *   - 场景源 id = "scene"，显示器采集源 id = "monitor_capture"（不是老版本的 obs_output）。
 */
function sceneCollection(monitorId) {
  const uid = () => crypto.randomUUID();
  const sceneUuid = uid();
  const videoUuid = uid();

  const audioDevice = (key, name, id) => ({
    prev_ver: 536870916,
    name: name,
    uuid: uid(),
    id: id,
    versioned_id: id,
    settings: { device_id: 'default', channels: 2 },
    mixers: 255, sync: 0, flags: 0, volume: 1.0, balance: 0.5,
    enabled: true, muted: false,
    'push-to-mute': false, 'push-to-mute-delay': 0,
    'push-to-talk': false, 'push-to-talk-delay': 0,
    hotkeys: {
      'libobs.mute': [], 'libobs.unmute': [],
      'libobs.push-to-mute': [], 'libobs.push-to-talk': []
    },
    deinterlace_mode: 0, deinterlace_field_order: 0, monitoring_type: 0,
    private_settings: {}
  });

  const videoItem = {
    name: '显示器采集',
    source_uuid: videoUuid,
    visible: true, locked: false, rot: 0.0, align: 5,
    bounds_type: 2, bounds_align: 0, bounds_crop: false,
    crop_left: 0, crop_top: 0, crop_right: 0, crop_bottom: 0,
    id: 1, group_item_backup: false,
    pos: { x: 0.0, y: 0.0 },
    scale: { x: 1.0, y: 1.0 },
    bounds: { x: VIDEO_W, y: VIDEO_H },
    scale_filter: 'disable',
    blend_method: 'default', blend_type: 'normal',
    show_transition: { duration: 0 },
    hide_transition: { duration: 0 },
    private_settings: {}
  };

  return {
    DesktopAudioDevice1: audioDevice('DesktopAudioDevice1', '桌面音频', 'wasapi_output_capture'),
    AuxAudioDevice1: audioDevice('AuxAudioDevice1', '麦克风/Aux', 'wasapi_input_capture'),
    current_scene: '游戏',
    current_program_scene: '游戏',
    scene_order: [{ name: '游戏' }],
    name: SCENE_COLLECTION,
    sources: [
      {
        prev_ver: 536870916,
        name: '游戏',
        uuid: sceneUuid,
        id: 'scene',
        versioned_id: 'scene',
        settings: {
          custom_size: false,
          id_counter: 1,
          items: [videoItem]
        },
        mixers: 0, sync: 0, flags: 0, volume: 1.0, balance: 0.5,
        enabled: true, muted: false,
        'push-to-mute': false, 'push-to-mute-delay': 0,
        'push-to-talk': false, 'push-to-talk-delay': 0,
        hotkeys: {
          'OBSBasic.SelectScene': [],
          'libobs.show_scene_item.1': [],
          'libobs.hide_scene_item.1': []
        },
        deinterlace_mode: 0, deinterlace_field_order: 0, monitoring_type: 0,
        canvas_uuid: '6c69626f-6273-4c00-9d88-c5136d61696e',
        private_settings: {}
      },
      {
        prev_ver: 536870916,
        name: '显示器采集',
        uuid: videoUuid,
        id: 'monitor_capture',
        versioned_id: 'monitor_capture',
        settings: {
          method: 0,              // 0=自动（DXGI，失败则 WGC）
          monitor_id: monitorId,  // EnumDisplayDevices(EDD_GET_DEVICE_INTERFACE_NAME) 的 DeviceID
          capture_cursor: true,
          force_sdr: false
        },
        mixers: 0, sync: 0, flags: 0, volume: 1.0, balance: 0.5,
        enabled: true, muted: false,
        'push-to-mute': false, 'push-to-mute-delay': 0,
        'push-to-talk': false, 'push-to-talk-delay': 0,
        hotkeys: {},
        deinterlace_mode: 0, deinterlace_field_order: 0, monitoring_type: 0,
        private_settings: {}
      }
    ],
    groups: [],
    quick_transitions: [
      { name: '直接切换', duration: 300, hotkeys: [], id: 1, fade_to_black: false },
      { name: '淡入淡出', duration: 300, hotkeys: [], id: 2, fade_to_black: false },
      { name: '淡入淡出', duration: 300, hotkeys: [], id: 3, fade_to_black: true }
    ],
    transitions: [],
    saved_projectors: [],
    canvases: [],
    current_transition: '淡入淡出',
    transition_duration: 300,
    preview_locked: false,
    scaling_enabled: false,
    scaling_level: -17,
    scaling_off_x: 0.0,
    scaling_off_y: 0.0,
    'virtual-camera': { type2: 3 },
    modules: {
      'scripts-tool': [],
      'output-timer': {
        streamTimerHours: 0, streamTimerMinutes: 0, streamTimerSeconds: 0,
        recordTimerHours: 0, recordTimerMinutes: 0, recordTimerSeconds: 0,
        autoStartStreamTimer: false, autoStartRecordTimer: false,
        pauseRecordTimer: false
      },
      'auto-scene-switcher': {
        interval: 300, non_matching_scene: '', switch_if_not_matching: false,
        active: false, switches: []
      },
      captions: { source: '', enabled: false, lang_id: 2052, provider: 'mssapi' }
    },
    version: 2
  };
}

/* ---------- profile（输出设置） ---------- */
/**
 * OBS 32 的 profile 配置段是 [Video] / [SimpleOutput] / [AdvOut] / [Audio] / [Stream1]。
 *
 * 两个实测坑：
 * 1) 老版本的 [Output] 段（Mode=Advanced / RecType=ffmpeg / FFMpeg* 那套）在 32.0.4
 *    已经**不再被读取**——照抄老格式会被静默忽略，录像退回默认的 mp4 + 默认路径。
 * 2) [Video] 段在 32.0.4 是一个**结构体**，整段只存「一条」逗号分隔的列表
 *    （OBS 自己写出来就是 ,BaseCX=1920,BaseCY=1080,... 这种单行）。
 *    逐行写成 BaseCX=1920 / BaseCY=1080 / ... 会被 OBS 当成一个整体字符串，
 *    结果所有成员都取默认值（输出 1280x720@30）。
 *    视频参数键名也变了：BaseCX/BaseCY/OutputCX/OutputCY/FPSType/FPSInt...
 *    （老版 BaseResX/OutputResX 在 32.0.4 的二进制里已经不存在）。
 */
function videoSection() {
  return [
    '[Video]',
    'BaseCX=' + VIDEO_W,
    'BaseCY=' + VIDEO_H,
    'OutputCX=' + VIDEO_W,
    'OutputCY=' + VIDEO_H,
    'FPSType=0',
    'FPSCommon=' + FPS,
    'FPSInt=' + FPS,
    'FPSNum=' + FPS,
    'FPSDen=1',
    'ScaleType=bicubic',
    'ColorFormat=NV12',
    'ColorSpace=709',
    'ColorRange=Partial',
    'SdrWhiteLevel=300',
    'HdrNominalPeakLevel=1000',
    ''
  ];
}

function profileIni() {
  return [
    '[General]',
    'Name=' + PROFILE,
    '',
    videoSection().join('\n'),
    '[SimpleOutput]',
    'FilePath=' + REC_DIR,
    'RecFormat2=mkv',
    'VBitrate=24000',
    'ABitrate=192',
    'UseAdvanced=true',
    'Preset=veryfast',
    'NVENCPreset2=p5',
    'RecQuality=Stream',
    'RecRB=false',
    'RecRBTime=20',
    'RecRBSize=512',
    'RecRBPrefix=Replay',
    'StreamAudioEncoder=aac',
    'RecAudioEncoder=aac',
    'RecTracks=1',
    'StreamEncoder=x264',
    'RecEncoder=x264',
    '',
    '[AdvOut]',
    'ApplyServiceSettings=true',
    'UseRescale=false',
    'TrackIndex=1',
    'VodTrackIndex=2',
    'Encoder=obs_x264',
    'RecType=Standard',
    'RecFilePath=' + REC_DIR,
    'RecFormat2=mkv',
    'RecUseRescale=false',
    'RecTracks=1',
    'RecEncoder=none',
    'FLVTrack=1',
    'StreamMultiTrackAudioMixes=1',
    'FFOutputToFile=true',
    'FFFilePath=' + REC_DIR,
    'FFExtension=mkv',
    'FFVBitrate=24000',
    'FFVGOPSize=' + (FPS * 2),
    'FFUseRescale=false',
    'FFIgnoreCompat=false',
    'FFABitrate=192',
    'FFAudioMixes=1',
    'Track1Bitrate=192',
    'Track2Bitrate=192',
    'Track3Bitrate=192',
    'Track4Bitrate=192',
    'Track5Bitrate=192',
    'Track6Bitrate=192',
    'RecSplitFileTime=0',
    'RecSplitFileSize=2048',
    'RecRB=false',
    'RecRBTime=20',
    'RecRBSize=512',
    'AudioEncoder=ffmpeg_aac',
    'RecAudioEncoder=ffmpeg_aac',
    '',
    '[Audio]',
    'SampleRate=48000',
    'Channels=2',
    'MonitoringDeviceId=default',
    'MonitoringDeviceName=default',
    'ChannelSetup=Stereo',
    'MeterDecayRate=23.53',
    'PeakMeterType=0',
    '',
    '[Stream1]',
    'IgnoreRecommended=false',
    'EnableMultitrackVideo=false',
    'MultitrackVideoMaximumAggregateBitrateAuto=true',
    'MultitrackVideoMaximumVideoTracksAuto=true',
    ''
  ].join('\n');
}

/* ---------- global.ini（指向当前 profile / 场景集合 + 视频设置） ---------- */
function obsExe() {
  const o = detectObs();
  return o ? o.exe : null;
}

/* ---------- ini 读写（行级、BOM 容错） ----------
 * 坑：OBS 的 ini 解析「先匹配先赢」（同一段/键出现多次时取第一个），
 *     且 OBS 自己写出的文件带 UTF-8 BOM。所以：
 *     1) 读出后先剥 BOM，再做整行匹配，避免 BOM 让段头匹配失败；
 *     2) 键值必须写进「第一个」同名段，而不是追加一个新段；
 *     3) 写回时恢复原来的 BOM 状态。
 */
function readIni(file) {
  if (!fs.existsSync(file)) return { text: '', bom: false };
  let text = fs.readFileSync(file, 'utf8');
  const bom = text.charCodeAt(0) === 0xFEFF;
  if (bom) text = text.slice(1);
  return { text: text, bom: bom };
}

function writeIni(file, text, bom) {
  fs.writeFileSync(file, (bom ? '\uFEFF' : '') + text, 'utf8');
}

function sectionHeaderIndex(lines, section) {
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim() === '[' + section + ']') return i;
  }
  return -1;
}

function sectionEndIndex(lines, from) {
  for (let i = from + 1; i < lines.length; i++) {
    if (/^\s*\[.+\]\s*$/.test(lines[i])) return i;
  }
  return lines.length;
}

/** 写入（或更新）某个段里的键；段不存在时才追加新段。 */
function setIniKey(text, section, key, val) {
  const lines = text.split(/\r?\n/);
  const head = sectionHeaderIndex(lines, section);
  if (head < 0) {
    while (lines.length && lines[lines.length - 1].trim() === '') lines.pop();
    lines.push('[' + section + ']', key + '=' + val, '');
    return lines.join('\n');
  }
  const end = sectionEndIndex(lines, head);
  for (let i = head + 1; i < end; i++) {
    const m = /^(\s*)([^=]+)=(.*)$/.exec(lines[i]);
    if (m && m[2].trim() === key) { lines[i] = key + '=' + val; return lines.join('\n'); }
  }
  let insertAt = end;
  while (insertAt > head + 1 && lines[insertAt - 1].trim() === '') insertAt--;
  lines.splice(insertAt, 0, key + '=' + val);
  return lines.join('\n');
}

/** 删除某个段里的键（不存在则不动）。 */
function delIniKey(text, section, key) {
  const lines = text.split(/\r?\n/);
  const head = sectionHeaderIndex(lines, section);
  if (head < 0) return text;
  const end = sectionEndIndex(lines, head);
  for (let i = head + 1; i < end; i++) {
    const m = /^(\s*)([^=]+)=(.*)$/.exec(lines[i]);
    if (m && m[2].trim() === key) { lines.splice(i, 1); return lines.join('\n'); }
  }
  return text;
}

/**
 * 删除重复出现的同名段（只保留第一个）。
 * 用于清理早期版本脚本追加的重复段——OBS 只读第一个，重复段会被静默忽略，
 * 留着容易让人误以为配置没生效。
 */
function dedupeSections(text, sections) {
  const lines = text.split(/\r?\n/);
  const seen = Object.create(null);
  const drop = [];
  for (let i = 0; i < lines.length; i++) {
    const m = /^\s*\[(.+)\]\s*$/.exec(lines[i]);
    if (!m) continue;
    const name = m[1].trim();
    if (sections.indexOf(name) < 0) continue;
    if (seen[name]) {
      const end = sectionEndIndex(lines, i);
      for (let k = i; k < end; k++) drop.push(k);
      seen[name] = false;
    } else {
      seen[name] = true;
    }
  }
  if (!drop.length) return text;
  return lines.filter((_, i) => drop.indexOf(i) < 0).join('\n');
}

function write() {
  const monitorId = detectDisplayId();
  const scenesDir = path.join(OBS_DIR, 'basic', 'scenes');
  const profDir = path.join(OBS_DIR, 'basic', 'profiles', PROFILE);
  fs.mkdirSync(scenesDir, { recursive: true });
  fs.mkdirSync(profDir, { recursive: true });
  fs.mkdirSync(REC_DIR, { recursive: true });

  fs.writeFileSync(path.join(scenesDir, SCENE_COLLECTION + '.json'), JSON.stringify(sceneCollection(monitorId), null, 4), 'utf8');
  fs.writeFileSync(path.join(profDir, 'basic.ini'), profileIni(), 'utf8');

  // user.ini：OBS 真正认的「当前 profile / 场景集合」（实测 global.ini 不作数）
  const upath = path.join(OBS_DIR, 'user.ini');
  const u = readIni(upath);
  let ut = u.text || '[General]\n';
  ut = dedupeSections(ut, ['Basic', 'General']);
  ut = setIniKey(ut, 'Basic', 'Profile', PROFILE);
  ut = setIniKey(ut, 'Basic', 'ProfileDir', PROFILE);
  ut = setIniKey(ut, 'Basic', 'SceneCollection', SCENE_COLLECTION);
  ut = setIniKey(ut, 'Basic', 'SceneCollectionFile', SCENE_COLLECTION + '.json');
  ut = setIniKey(ut, 'General', 'FirstRun', 'false');
  writeIni(upath, ut, u.bom);

  // global.ini：保留其他段，仅同步同名键
  const gpath = path.join(OBS_DIR, 'global.ini');
  const g = readIni(gpath);
  let gt = g.text || '';
  gt = dedupeSections(gt, ['Basic', 'General', 'Video']);
  gt = setIniKey(gt, 'Basic', 'Profile', PROFILE);
  gt = setIniKey(gt, 'Basic', 'SceneCollectionFile', SCENE_COLLECTION);
  // global.ini 的 [Video] 只放渲染器（OBS 自己就这么写）；分辨率/帧率归 profile 的 [Video] 结构体
  ['BaseCX', 'BaseCY', 'OutputCX', 'OutputCY', 'FPSType', 'FPSCommon', 'FPSInt', 'FPSNum', 'FPSDen']
    .forEach(k => { gt = delIniKey(gt, 'Video', k); });
  writeIni(gpath, gt, g.bom);

  console.log('已写入 OBS 配置目录:', OBS_DIR);
  console.log('  场景集合 :', path.join(scenesDir, SCENE_COLLECTION + '.json'));
  console.log('  profile  :', path.join(profDir, 'basic.ini'));
  console.log('  user.ini : 已指向 ' + PROFILE + '（FirstRun=false）');
  console.log('  显示器   :', monitorId);
  console.log('  录制规格 : ' + VIDEO_W + 'x' + VIDEO_H + '@' + FPS + ' (MKV / x264 veryfast CRF20)');
  console.log('  录像目录 :', REC_DIR);
}

function dump() {
  const scenesDir = path.join(OBS_DIR, 'basic', 'scenes');
  console.log('--- user.ini（生效开关在这里）---');
  const up = path.join(OBS_DIR, 'user.ini');
  console.log(fs.existsSync(up) ? readIni(up).text : '(不存在)');
  console.log('--- global.ini ---');
  const gp = path.join(OBS_DIR, 'global.ini');
  console.log(fs.existsSync(gp) ? readIni(gp).text : '(不存在)');
  for (const f of fs.existsSync(scenesDir) ? fs.readdirSync(scenesDir) : []) {
    console.log('--- scenes/' + f + ' ---');
    console.log(fs.readFileSync(path.join(scenesDir, f), 'utf8').slice(0, 4000));
  }
  const profRoot = path.join(OBS_DIR, 'basic', 'profiles');
  for (const p of fs.existsSync(profRoot) ? fs.readdirSync(profRoot) : []) {
    const bi = path.join(profRoot, p, 'basic.ini');
    console.log('--- profiles/' + p + '/basic.ini ---');
    console.log(fs.existsSync(bi) ? fs.readFileSync(bi, 'utf8') : '(无 basic.ini)');
  }
}

function launch() {
  const exe = obsExe();
  if (!exe) { console.error('找不到 obs64.exe，请先安装 OBS Studio'); process.exit(1); }
  const portable = detectObs().portable;
  const args = portable ? ['--portable'] : [];
  console.log('启动 OBS:', exe, args.join(' '));
  // 关键：工作目录必须是 exe 目录，否则 OBS 找不到 locale/en-US.ini 直接退出
  const p = spawn(exe, args, { detached: true, stdio: 'ignore', cwd: path.dirname(exe) });
  p.unref();
  console.log('OBS PID:', p.pid);
}

const args = process.argv.slice(2);
if (args.indexOf('--dump') >= 0) dump();
else {
  write();
  if (args.indexOf('--launch') >= 0) launch();
}
