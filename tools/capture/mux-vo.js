'use strict';
/**
 * 《钢铁脉冲》宣传片流水线 · 轨道 B 后期合成
 * 把 OBS 实机素材 + TTS 旁白合成成成片：精剪（去头去尾 / 追加片尾卡）+ 混音 + 字幕。
 *
 * 用法：
 *   node tools/capture/mux-vo.js --script tools/capture/voiceover-obs.json \
 *        --source ".tmp/capture/obs/2026-12-06 20-57-42.mkv" \
 *        --out ".tmp/capture/obs/steel-pulse-vo.mp4"
 *
 * 参数：
 *   --script    旁白剧本 JSON（narration 数组，t = 成片时间轴秒数）
 *   --source    OBS 原始素材（mkv）
 *   --out       输出 mp4
 *   --voice-dir 逐行 mp3 目录（默认 .tmp/capture/voice-obs）
 *   --head      剪掉片头秒数（默认 1.6，剪掉 OBS 自录屏）
 *   --tail      剪到第几秒（默认 272.2，剪掉 Alt+Tab 段）
 *   --title     追加到结尾的片尾卡片段 "start:end"（默认 1.6:5.0）
 *   --bg        游戏原声音量（默认 0.30）
 *   --srt       额外输出字幕文件路径
 *   --dry       只算时间轴与检查压音，不调用 ffmpeg
 */
const fs = require('fs');
const path = require('path');
const L = require('./lib.js');

function parseArgs(argv) {
  const a = {};
  for (let i = 2; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) continue;
    const k = argv[i].slice(2);
    const v = (i + 1 < argv.length && !argv[i + 1].startsWith('--')) ? argv[++i] : '1';
    a[k] = v;
  }
  return a;
}

function srtTime(sec) {
  const ms = Math.round(sec * 1000);
  const h = Math.floor(ms / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const u = ms % 1000;
  const p = (n, w) => String(n).padStart(w || 2, '0');
  return p(h) + ':' + p(m) + ':' + p(s) + ',' + p(u, 3);
}

async function main() {
  const a = parseArgs(process.argv);
  const scriptFile = a.script || 'tools/capture/voiceover-obs.json';
  const src = a.source;
  const out = a.out || '.tmp/capture/obs/steel-pulse-vo.mp4';
  const voiceDir = a['voice-dir'] || '.tmp/capture/voice-obs';
  const head = a.head !== undefined ? parseFloat(a.head) : 1.6;
  const tail = a.tail !== undefined ? parseFloat(a.tail) : 272.2;
  const title = a.title !== undefined && a.title !== '0' ? a.title : '1.6:5.0';
  const bgVol = a.bg !== undefined ? parseFloat(a.bg) : 0.30;

  if (!src) throw new Error('缺少 --source');
  const data = JSON.parse(fs.readFileSync(scriptFile, 'utf8'));
  const narration = data.narration || [];
  if (!narration.length) throw new Error('剧本没有 narration');

  const ff = L.findBinary('ffmpeg');
  const fp = L.findBinary('ffprobe');
  const srcDur = L.probeDuration(fp, src);

  /* ---------- 量每行旁白时长，检查压音 ---------- */
  const lines = narration.map(n => {
    const f = path.join(voiceDir, n.id + '.mp3');
    if (!fs.existsSync(f)) throw new Error('缺少旁白音频：' + f);
    const dur = L.probeDuration(fp, f);
    return { id: n.id, t: parseFloat(n.t), dur: dur, end: parseFloat(n.t) + dur, text: n.text };
  });

  let overlaps = 0;
  let prevEnd = 0;
  let total = 0;
  console.log('--- 旁白时间轴 ---');
  for (const l of lines) {
    const gap = l.t - prevEnd;
    if (gap < 0) overlaps++;
    console.log(
      l.id + '  start=' + l.t.toFixed(2).padStart(7) +
      '  dur=' + l.dur.toFixed(2).padStart(5) +
      '  end=' + l.end.toFixed(2).padStart(7) +
      '  gap=' + gap.toFixed(2).padStart(6) + (gap < 0 ? '   <<< 压音' : '')
    );
    prevEnd = Math.max(prevEnd, l.end);
    total += l.dur;
  }
  const outDur = (tail - head) + (title !== '0' ? (parseFloat(title.split(':')[1]) - parseFloat(title.split(':')[0])) : 0);
  console.log('旁白总长 ' + total.toFixed(1) + 's / 成片 ' + outDur.toFixed(1) + 's = ' + Math.round(total / outDur * 100) + '%');
  console.log('压音 ' + overlaps + ' 处' + (overlaps ? '  <<< 需要挪时间码' : ''));
  if (overlaps) throw new Error('存在压音，先修时间码再合成');

  /* ---------- 字幕 ---------- */
  if (a.srt) {
    const srt = lines.map((l, i) =>
      (i + 1) + '\n' + srtTime(l.t) + ' --> ' + srtTime(l.end) + '\n' + l.text
    ).join('\n\n') + '\n';
    L.ensureDir(path.dirname(path.resolve(a.srt)));
    fs.writeFileSync(a.srt, srt, 'utf8');
    console.log('字幕已写出：' + a.srt);
  }

  if (a.dry) { console.log('--dry：跳过编码'); return; }

  /* ---------- 拼 filter_complex ---------- */
  const inArgs = [];
  const fc = [];
  const tSeg = title !== '0' ? title.split(':').map(Number) : null;

  fc.push('[0:v]trim=start=' + head + ':end=' + tail + ',setpts=PTS-STARTPTS[v1]');
  fc.push('[0:a]atrim=start=' + head + ':end=' + tail + ',asetpts=PTS-STARTPTS[b1]');
  if (tSeg) {
    fc.push('[0:v]trim=start=' + tSeg[0] + ':end=' + tSeg[1] + ',setpts=PTS-STARTPTS[v2]');
    fc.push('[0:a]atrim=start=' + tSeg[0] + ':end=' + tSeg[1] + ',asetpts=PTS-STARTPTS[b2]');
    fc.push('[v1][v2]concat=n=2:v=1:a=0[vcat]');
    fc.push('[b1][b2]concat=n=2:v=0:a=1[bcat]');
  } else {
    fc.push('[v1]null[vcat]');
    fc.push('[b1]anull[bcat]');
  }
  fc.push('[bcat]volume=' + bgVol + '[bg]');

  const voLabels = [];
  lines.forEach((l, i) => {
    inArgs.push('-i', path.join(voiceDir, l.id + '.mp3'));
    const idx = i + 1;
    const ms = Math.round(l.t * 1000);
    fc.push('[' + idx + ':a]adelay=' + ms + '|' + ms + ',aresample=48000[a' + idx + ']');
    voLabels.push('[a' + idx + ']');
  });
  fc.push(voLabels.join('') + 'amix=inputs=' + lines.length + ':duration=longest:normalize=0[vo]');
  fc.push('[bg][vo]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.95:level=disabled,afade=t=out:st=' + (outDur - 2).toFixed(2) + ':d=2[aout]');
  fc.push('[vcat]fade=t=out:st=' + (outDur - 2).toFixed(2) + ':d=2[vout]');

  const args = ['-y', '-i', src].concat(inArgs).concat([
    '-filter_complex', fc.join(';'),
    '-map', '[vout]', '-map', '[aout]',
    '-c:v', 'libx264', '-preset', 'fast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '60',
    '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
    '-movflags', '+faststart',
    out
  ]);

  console.log('--- 编码中（' + outDur.toFixed(1) + 's / 1080p60）---');
  const t0 = Date.now();
  await L.runFfmpeg(ff, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  console.log('完成：' + out + '  用时 ' + Math.round((Date.now() - t0) / 1000) + 's');
  const made = L.probeDuration(fp, out);
  console.log('成片时长 ' + made.toFixed(1) + 's（源素材 ' + srcDur.toFixed(1) + 's）');
}

main().catch(e => { console.error('[mux-vo] ' + e.message); process.exit(1); });
