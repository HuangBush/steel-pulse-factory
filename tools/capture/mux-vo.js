'use strict';
/**
 * 《钢铁脉冲》宣传片流水线 · 轨道 B 后期合成
 * 把 OBS 实机素材 + TTS 旁白合成成成片：精剪（多片段裁切 / 去头去尾 / 追加片尾卡）+ 混音 + 字幕 + 片尾 CTA 板。
 *
 * 用法：
 *   node tools/capture/mux-vo.js --script tools/capture/voiceover-short.json \
 *        --source ".tmp/capture/obs/2026-12-06 20-57-42.mkv" \
 *        --out ".tmp/capture/obs/steel-pulse-short.mp4"
 *
 * 参数：
 *   --script      旁白剧本 JSON（narration 数组，t = 成片时间轴秒数）
 *   --source      OBS 原始素材（mkv）
 *   --out         输出 mp4
 *   --voice-dir   逐行 mp3 目录（默认按剧本名推导：.tmp/capture/voice-<剧本名>）
 *   --segments    多片段剪辑 "起:止,起:止,..."（源素材时间码，依次裁切拼接）；给了就用它，忽略 head/tail/title
 *   --head        剪掉片头秒数（默认 1.6）
 *   --tail        剪到第几秒（默认 272.2）
 *   --title       追加到结尾的片尾卡片段 "start:end"（默认 1.6:5.0）
 *   --bg          游戏原声音量（默认 0.30）
 *   --bgm         BGM 文件（wav/mp3），与旁白做侧链闪避
 *   --bgm-vol     BGM 音量（默认 0.20）
 *   --popups      节拍大字卡 "起:时长:文字,起:时长:文字,..."（居中显示）
 *   --endcard     片尾 CTA 文字 "第一行|第二行"；给了就在最后一段烧进去
 *   --font        drawtext 字体文件（默认 C:\Windows\Fonts\msyh.ttc）
 *   --srt         额外输出字幕文件路径
 *   --dry         只算时间轴与检查压音，不调用 ffmpeg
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

/** ffmpeg 滤镜里的文本要转义 : ' \ */
function escText(s) {
  return String(s).replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/:/g, '\\:');
}

async function main() {
  const a = parseArgs(process.argv);
  const scriptFile = a.script || 'tools/capture/voiceover-obs.json';
  const src = a.source;
  const out = a.out || '.tmp/capture/obs/steel-pulse-vo.mp4';
  const scriptName = path.basename(scriptFile, path.extname(scriptFile));
  const voiceDir = a['voice-dir'] || path.join('.tmp/capture', 'voice-' + scriptName.replace(/^voiceover-/, ''));
  const head = a.head !== undefined ? parseFloat(a.head) : 1.6;
  const tail = a.tail !== undefined ? parseFloat(a.tail) : 272.2;
  const title = a.title !== undefined && a.title !== '0' ? a.title : '1.6:5.0';
  const bgVol = a.bg !== undefined ? parseFloat(a.bg) : 0.30;
  const fontFile = a.font || 'C:\\Windows\\Fonts\\msyh.ttc';

  if (!src) throw new Error('缺少 --source');
  const data = JSON.parse(fs.readFileSync(scriptFile, 'utf8'));
  const narration = data.narration || [];
  if (!narration.length) throw new Error('剧本没有 narration');

  const ff = L.findBinary('ffmpeg');
  const fp = L.findBinary('ffprobe');
  const srcDur = L.probeDuration(fp, src);

  /* ---------- 片段表 ---------- */
  let segs = [];
  const segSrc = a.segments || (data.segments ? data.segments.join(',') : '');
  if (segSrc) {
    segs = String(segSrc).split(',').map(s => s.trim().split(':').map(Number));
  } else {
    segs.push([head, tail]);
    if (title !== '0') {
      const t = title.split(':').map(Number);
      segs.push([t[0], t[1]]);
    }
  }
  let outDur = 0;
  console.log('--- 片段表（源素材时间码 → 成片时间码）---');
  for (const s of segs) {
    console.log('  ' + s[0].toFixed(2).padStart(7) + ' → ' + s[1].toFixed(2).padStart(7) +
      '   输出 ' + outDur.toFixed(2).padStart(7) + ' → ' + (outDur + (s[1] - s[0])).toFixed(2));
    outDur += s[1] - s[0];
  }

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
  console.log('旁白总长 ' + total.toFixed(1) + 's / 成片 ' + outDur.toFixed(1) + 's = ' + Math.round(total / outDur * 100) + '%');
  console.log('压音 ' + overlaps + ' 处' + (overlaps ? '  <<< 需要挪时间码' : ''));
  if (overlaps) throw new Error('存在压音，先修时间码再合成');
  if (prevEnd > outDur) console.log('  注意：最后一句结束于 ' + prevEnd.toFixed(2) + 's，超出成片 ' + outDur.toFixed(2) + 's');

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
  const vSeg = [];
  const bSeg = [];
  segs.forEach((s, i) => {
    fc.push('[0:v]trim=start=' + s[0] + ':end=' + s[1] + ',setpts=PTS-STARTPTS[v' + i + ']');
    fc.push('[0:a]atrim=start=' + s[0] + ':end=' + s[1] + ',asetpts=PTS-STARTPTS[b' + i + ']');
    vSeg.push('[v' + i + ']');
    bSeg.push('[b' + i + ']');
  });
  fc.push(vSeg.join('') + 'concat=n=' + segs.length + ':v=1:a=0[vcat]');
  fc.push(bSeg.join('') + 'concat=n=' + segs.length + ':v=0:a=1[bcat]');
  fc.push('[bcat]volume=' + bgVol + '[bg]');

  /* ---------- 片尾 CTA 板 + 节拍大字卡 ---------- */
  let vLabel = '[vcat]';
  const ff2 = fontFile.replace(/\\/g, '/').replace(/:/g, '\\:');

  if (a.popups) {
    const pops = String(a.popups).split(',').map(s => {
      const p = s.split(':');
      return { t: parseFloat(p[0]), d: parseFloat(p[1]), text: p.slice(2).join(':') };
    });
    const draw = pops.map((p, i) => {
      const color = i % 2 === 0 ? '0xFFD166' : '0x6BE8FF';
      return "drawtext=fontfile='" + ff2 + "':text='" + escText(p.text) + "':x=(w-text_w)/2:y=(h-text_h)/2-40" +
        ':fontsize=78:fontcolor=' + color + ':borderw=6:bordercolor=0x0A0E17' +
        ':box=1:boxcolor=0x0A0E17@0.62:boxborderw=26' +
        ":enable='between(t," + p.t.toFixed(2) + ',' + (p.t + p.d).toFixed(2) + ")'";
    });
    fc.push('[vcat]' + draw.join(',') + '[vpop]');
    vLabel = '[vpop]';
    console.log('节拍大字卡 ' + pops.length + ' 张：' + pops.map(p => p.text).join(' / '));
  }

  if (a.endcard) {
    const lines2 = String(a.endcard).split('|');
    const lastLen = segs[segs.length - 1][1] - segs[segs.length - 1][0];
    const st = Math.max(0, outDur - lastLen);
    const sizes = [58, 34, 26];
    const colors = ['0xFFD166', '0xE8F4FF', '0x8FB8D0'];
    const ys = ['h-250', 'h-160', 'h-100'];
    const draw = [];
    lines2.forEach((txt, i) => {
      draw.push("drawtext=fontfile='" + ff2 + "':text='" + escText(txt) + "':x=(w-text_w)/2:y=" + (ys[i] || ys[2]) +
        ':fontsize=' + (sizes[i] || sizes[2]) + ':fontcolor=' + (colors[i] || colors[2]) +
        ':box=1:boxcolor=0x000000@0.55:boxborderw=16' +
        ":enable='between(t," + st.toFixed(2) + ',' + outDur.toFixed(2) + ")'");
    });
    fc.push(vLabel + draw.join(',') + '[vcard]');
    vLabel = '[vcard]';
    console.log('片尾 CTA 板：' + lines2.join(' / ') + '（' + st.toFixed(1) + 's 起）');
  }

  const voLabels = [];
  lines.forEach((l, i) => {
    inArgs.push('-i', path.join(voiceDir, l.id + '.mp3'));
    const idx = i + 1;
    const ms = Math.round(l.t * 1000);
    fc.push('[' + idx + ':a]adelay=' + ms + '|' + ms + ',aresample=48000[a' + idx + ']');
    voLabels.push('[a' + idx + ']');
  });
  fc.push(voLabels.join('') + 'amix=inputs=' + lines.length + ':duration=longest:normalize=0[vo]');

  if (a.bgm) {
    const bgmIdx = lines.length + 1;
    const bgmVol = a['bgm-vol'] !== undefined ? parseFloat(a['bgm-vol']) : 0.20;
    inArgs.push('-i', a.bgm);
    fc.push('[' + bgmIdx + ':a]aresample=48000,volume=' + bgmVol + '[bgmraw]');
    // 人声当侧链：有人说话时 BGM 自动闪避
    fc.push('[vo]asplit=2[vo_out][vo_sc]');
    fc.push('[bgmraw][vo_sc]sidechaincompress=threshold=0.02:ratio=6:attack=8:release=320[bgmduck]');
    fc.push('[vo_out][bgmduck][bg]amix=inputs=3:duration=first:normalize=0[aout]');
    console.log('BGM：' + a.bgm + '  音量 ' + bgmVol + '（人声侧链闪避）');
  } else {
    fc.push('[bg][vo]amix=inputs=2:duration=first:normalize=0[aout]');
  }
  fc.push('[aout]alimiter=limit=0.95:level=disabled[aout2]');

  const args = ['-y', '-i', src].concat(inArgs).concat([
    '-filter_complex', fc.join(';'),
    '-map', vLabel, '-map', '[aout2]',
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
