'use strict';
/**
 * 《钢铁脉冲》宣传片 · 一键出片编排
 *
 *   旁白合成(edge-tts) → 实时录屏(Playwright recordVideo + 页内音频抓流)
 *   → 闪光标记定位裁切点 → 混流成片 → 抽帧自检
 *
 * 用法：
 *   node tools/capture/make.js tools/capture/sample.json
 *   node tools/capture/make.js tools/capture/sample.json --out .tmp/capture --port 8731 --headed
 */
const fs = require('fs');
const path = require('path');
const { spawn, spawnSync, execSync } = require('child_process');
const lib = require('./lib.js');
const { record } = require('./rec.js');

const ROOT = path.resolve(__dirname, '..', '..');
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i > 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}
function has(name) { return process.argv.indexOf('--' + name) >= 0; }

function run(cmd, args, opts) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...(opts || {}) });
    let out = '', err = '';
    p.stdout.on('data', d => { out += d.toString(); });
    p.stderr.on('data', d => { err += d.toString(); });
    p.on('error', reject);
    p.on('close', code => code === 0 ? resolve({ out, err }) : reject(new Error(cmd + ' 退出码 ' + code + '\n' + err.slice(-1500))));
  });
}

/* ---------- 读取视频每帧的时间戳 ---------- */
function ffprobePts(ffprobe, file) {
  const out = execSync('"' + ffprobe + '" -v error -select_streams v:0 -show_entries frame=pts_time -of csv=p=0 "' + file + '"',
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024 });
  return out.trim().split('\n').map(s => parseFloat(s)).filter(v => !isNaN(v));
}

/* ---------- 用亮度峰值定位闪光标记帧 ---------- */
function findFlash(ffmpeg, ffprobe, videoFile) {
  const r = spawnSync(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-i', videoFile,
    '-vf', 'scale=8:8,format=gray', '-f', 'rawvideo', '-pix_fmt', 'gray', 'pipe:1'],
    { maxBuffer: 512 * 1024 * 1024, windowsHide: true });
  if (r.error) { console.log('   [flash] ffmpeg 取帧失败:', r.error.message); return null; }
  const buf = r.stdout || Buffer.alloc(0);
  const SZ = 64;
  const n = Math.floor(buf.length / SZ);
  if (!n) return null;
  const lum = new Float64Array(n);
  let max = 0;
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let j = 0; j < SZ; j++) s += buf[i * SZ + j];
    lum[i] = s / SZ;
    if (lum[i] > max) max = lum[i];
  }
  const thr = max * 0.92;
  let last = -1;
  for (let i = n - 1; i >= 0; i--) { if (lum[i] >= thr) { last = i; break; } }
  if (last < 0) return null;
  let first = last;
  while (first > 0 && lum[first - 1] >= thr) first--;
  const pts = ffprobePts(ffprobe, videoFile);
  return {
    frame: first, lastFrame: last, frameCount: n, maxLuma: max,
    pts: (pts[first] != null ? pts[first] : 0)
  };
}

(async () => {
  const scriptPath = path.resolve(process.argv[2] || path.join(__dirname, 'sample.json'));
  const outRoot = path.resolve(arg('out', path.join(ROOT, '.tmp', 'capture')));
  const port = parseInt(arg('port', '8731'), 10);
  // 默认带窗（有 GPU 才能跑到 60fps）；--headless 走无头模式，但不建议用于成片
  const headless = has('headless');
  const script = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
  const outDir = lib.ensureDir(path.join(outRoot, path.basename(scriptPath, '.json')));
  const voiceDir = lib.ensureDir(path.join(outDir, 'voice'));
  const ffmpeg = lib.findBinary('ffmpeg');
  const ffprobe = lib.findBinary('ffprobe');

  console.log('== 剧本:', scriptPath);
  console.log('== 输出:', outDir, headless ? '(无头模式-低帧率)' : '(带窗模式-60fps)');

  /* ---------- 1) 旁白 ---------- */
  let voices = [];
  try {
    console.log('== 1/4 合成中文旁白 (edge-tts)');
    await run('python', [path.join(__dirname, 'tts.py'), '--script', scriptPath, '--outdir', voiceDir],
      { env: { ...process.env, PYTHONIOENCODING: 'utf-8', HTTP_PROXY: '', HTTPS_PROXY: '', http_proxy: '', https_proxy: '' } });
    const manifest = JSON.parse(fs.readFileSync(path.join(voiceDir, 'manifest.json'), 'utf8'));
    for (const v of manifest) {
      v.duration = lib.probeDuration(ffprobe, v.file);
      voices.push(v);
      console.log('   ' + v.id + '  ' + v.duration.toFixed(2) + 's  ' + v.text);
    }
  } catch (e) {
    console.log('!! 旁白合成失败（本次成片不带配音）:', e.message.split('\n')[0]);
  }

  /* ---------- 2) 录屏 ---------- */
  console.log('== 2/4 实时录制');
  const { server, url } = await lib.serve(ROOT, port);
  const gameFile = script.gameFile || 'steel-pulse-factory.html';

  // 字幕窗口按旁白实际时长生成，保证字幕和语音严格对齐
  const actions = (timeline_actions(script));
  for (const v of voices) {
    const line = (script.narration || []).find(n => n.id === v.id);
    if (!line) continue;
    actions.push({ t: line.t, type: 'sub', text: line.text });
    actions.push({ t: line.t + (v.duration || 3) + 0.35, type: 'clearSub' });
  }
  actions.sort((a, b) => a.t - b.t);

  const rec = await record({
    gameUrl: url + gameFile,
    outDir,
    profileDir: path.join(outRoot, 'chrome-profile'),
    windowW: (script.window && script.window.w) || 1600,
    windowH: (script.window && script.window.h) || 900,
    headless: headless,
    timeline: { actions, duration: (script.timeline && script.timeline.duration) || 30 }
  });
  server.close();

  /* ---------- 3) 编码帧 → 定位同步点 → 混流 ---------- */
  console.log('== 3/4 编码画面并混流');
  const rawFile = path.join(outDir, 'raw.mp4');
  // 用实测帧率做 CFR：总时长与墙钟一致，避免用 concat demuxer（它会把图片流压回 25fps）
  await run(ffmpeg, [
    '-hide_banner', '-loglevel', 'warning', '-y',
    '-framerate', rec.fps.toFixed(4), '-i', path.join(rec.frameDir, 'f_%05d.jpg'),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '17', '-pix_fmt', 'yuv420p',
    rawFile
  ]);
  console.log('   原始视频:', rawFile, (fs.statSync(rawFile).size / 1048576).toFixed(1) + ' MB');

  const flash = findFlash(ffmpeg, ffprobe, rawFile);
  let trimStart = 0;
  if (flash) {
    trimStart = flash.pts + (rec.timelineStartWall - rec.markWall) / 1000;
    console.log('   闪光标记: 帧 ' + flash.frame + '-' + flash.lastFrame + ' / 共 ' + flash.frameCount +
      ' 帧, 视频时间 ' + flash.pts.toFixed(3) + 's, 裁切点 ' + trimStart.toFixed(3) + 's');
  } else {
    console.log('   !! 没找到闪光标记，裁切点置 0');
  }

  const outW = (script.output && script.output.width) || 1920;
  const outH = (script.output && script.output.height) || 1080;
  const finalFile = path.join(outDir, (script.output && script.output.file) || 'final.mp4');

  const inputs = ['-ss', trimStart.toFixed(3), '-i', rawFile];
  const filters = [];
  const mixLabels = [];
  let idx = 1; // 输入 0 是视频，音频从 1 开始编号

  if (rec.audioFile && fs.existsSync(rec.audioFile)) {
    inputs.push('-i', rec.audioFile);
    const off = (rec.audioStartWall - rec.timelineStartWall) / 1000;
    if (off >= 0) filters.push(`[${idx}:a]adelay=${Math.round(off * 1000)}:all=1,volume=0.85[ga]`);
    else filters.push(`[${idx}:a]atrim=start=${(-off).toFixed(3)},asetpts=PTS-STARTPTS,volume=0.85[ga]`);
    mixLabels.push('[ga]');
    idx++;
  }

  for (const v of voices) {
    if (!fs.existsSync(v.file)) continue;
    inputs.push('-i', v.file);
    const line = (script.narration || []).find(n => n.id === v.id);
    const delay = Math.max(0, Math.round((line ? line.t : 0) * 1000));
    const label = 'v' + idx;
    filters.push(`[${idx}:a]adelay=${delay}:all=1,volume=1.15[${label}]`);
    mixLabels.push('[' + label + ']');
    idx++;
  }

  const fc = filters.length
    ? filters.join(';') + ';' + mixLabels.join('') +
      `amix=inputs=${mixLabels.length}:normalize=0:dropout_transition=0,alimiter=limit=0.95[aout]`
    : null;

  const args = ['-hide_banner', '-loglevel', 'warning', '-y'];
  args.push(...inputs);
  if (fc) args.push('-filter_complex', fc, '-map', '0:v', '-map', '[aout]');
  else args.push('-an');
  args.push(
    '-vf', `scale=${outW}:${outH}:flags=lanczos`,
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '19', '-pix_fmt', 'yuv420p', '-r', '60',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-movflags', '+faststart', '-shortest',
    finalFile
  );
  await run(ffmpeg, args);
  console.log('   成片:', finalFile, (fs.statSync(finalFile).size / 1048576).toFixed(1) + ' MB');

  /* ---------- 4) 自检 ---------- */
  console.log('== 4/4 自检');
  const dur = lib.probeDuration(ffprobe, finalFile);
  console.log('   时长:', dur.toFixed(2), 's');
  const shots = [];
  for (const frac of [0.08, 0.35, 0.62, 0.9]) {
    const ts = Math.max(0.1, dur * frac);
    const p = path.join(outDir, 'check_' + Math.round(frac * 100) + '.png');
    await run(ffmpeg, ['-hide_banner', '-loglevel', 'error', '-y', '-ss', ts.toFixed(2), '-i', finalFile, '-vframes', '1', p]);
    shots.push(p);
  }
  console.log('   自检帧:', shots.join(' '));
  console.log('DONE ' + finalFile);
  process.exit(0);
})().catch(e => { console.error('FAIL:', e); process.exit(1); });

function timeline_actions(script) {
  return ((script.timeline && script.timeline.actions) || []).slice();
}
