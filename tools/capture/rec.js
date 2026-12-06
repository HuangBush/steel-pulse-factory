'use strict';
/**
 * 《钢铁脉冲》宣传片 · 录制器
 *
 * 选型与踩坑记录（都是实测结论）：
 *  1) ffmpeg gdigrab 抓屏幕 —— 废掉。它抓的是「屏幕上那块像素」，任何窗口盖在前面就录到别的东西
 *     （实测录到了桌面端登录界面）。除非把窗口强制置顶，否则不可用。
 *  2) Playwright 内建 recordVideo —— 像素干净、不怕遮挡，但源码里把帧率硬顶在 25fps
 *     （lib/server/screencast.js: "Aiming for 25 fps by default"），游戏视频太糊。
 *  3) 最终方案：绕过 Playwright 的节流，用 CDP 原始 Page.startScreencast 自己收帧。
 *     实测带窗模式 59.8fps（页面 rAF 60.7fps），无头模式只有 18fps（无 GPU，软渲染）。
 *     每一帧带 CDP 时间戳，落盘后用 concat demuxer 按真实时长拼回去，帧率与墙钟严格对齐。
 *  4) 音画对齐：录制前插一帧纯白闪光标记，事后按亮度峰值定位它，把「墙钟时间」精确换算成
 *     「视频时间轴」，旁白与游戏原声都按它对齐。
 *
 * 时间基准：
 *  - timelineStartWall = 页面就绪的时刻（时间轴 t=0），所有 actions 的 t 都相对它
 *  - markWall = 闪光标记打出的时刻（早于时间轴起点，成片时会裁掉）
 */
const fs = require('fs');
const path = require('path');
const lib = require('./lib.js');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

/* ---------- 页内注入：WebAudio → MediaStream → MediaRecorder ---------- */
const AUDIO_INIT = `
(() => {
  const OrigAC = window.AudioContext || window.webkitAudioContext;
  if (!OrigAC) return;
  window.__cap = { chunks: [], started: 0, rec: null, err: null, ctxs: 0 };
  function patch(ctx){
    if (ctx.__capPatched) return;
    ctx.__capPatched = true;
    try {
      const msd = ctx.createMediaStreamDestination();
      ctx.__capMsd = msd;
      const origConnect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function(dest){
        const r = origConnect.call(this, dest);
        try {
          if (dest === ctx.destination && ctx.__capMsd) origConnect.call(this, ctx.__capMsd);
        } catch (e) {}
        return r;
      };
      const rec = new MediaRecorder(msd.stream, { mimeType: 'audio/webm;codecs=opus' });
      rec.ondataavailable = function(e){ if (e.data && e.data.size) window.__cap.chunks.push(e.data); };
      rec.start(500);
      window.__cap.rec = rec;
      window.__cap.started = Date.now();
      window.__cap.ctx = ctx;
    } catch (e) { window.__cap.err = String(e); }
  }
  function Wrapped(){
    const ctx = new OrigAC();
    patch(ctx);
    window.__cap.ctxs++;
    return ctx;
  }
  Wrapped.prototype = OrigAC.prototype;
  Object.setPrototypeOf(Wrapped, OrigAC);
  window.AudioContext = Wrapped;
})();
`;

/* ---------- 字幕覆盖层（画在 #stage 里，和画布同源，不会缩放糊） ---------- */
const SUB_LAYER = `
(() => {
  const stage = document.getElementById('stage');
  if (!stage) return false;
  const c = document.getElementById('game');
  const w = c ? c.getBoundingClientRect().width : 960;
  const fs = Math.max(16, Math.round(w / 46));
  const box = document.createElement('div');
  box.id = '__capSub';
  box.style.cssText = [
    'position:absolute', 'left:50%', 'bottom:5%', 'transform:translateX(-50%)',
    'max-width:84%', 'padding:' + Math.round(fs * 0.42) + 'px ' + Math.round(fs * 0.85) + 'px',
    'border-radius:' + Math.round(fs * 0.35) + 'px',
    'background:rgba(5,9,14,0.74)', 'border:1px solid rgba(120,200,255,0.25)',
    'color:#eaf6ff', 'font:600 ' + fs + 'px/1.4 "Microsoft YaHei","Segoe UI",sans-serif',
    'text-align:center', 'letter-spacing:1px', 'opacity:0',
    'text-shadow:0 2px 8px rgba(0,0,0,.95)', 'white-space:pre-wrap',
    'pointer-events:none', 'z-index:99999', 'transition:opacity .16s ease'
  ].join(';');
  stage.appendChild(box);
  window.__setSub = function(txt){ box.textContent = txt || ''; box.style.opacity = txt ? '1' : '0'; };
  return true;
})();
`;

/* ---------- 同步闪光标记 ---------- */
const FLASH_LAYER = `
(() => {
  const d = document.createElement('div');
  d.id = '__capFlash';
  d.style.cssText = 'position:fixed;left:0;top:0;width:100vw;height:100vh;background:#ffffff;opacity:0;pointer-events:none;z-index:999999;';
  document.body.appendChild(d);
  window.__flash = function(on){ d.style.opacity = on ? '1' : '0'; };
  return true;
})();
`;

/* ---------- 主录制流程 ---------- */
async function record(cfg) {
  const outDir = lib.ensureDir(cfg.outDir);
  const frameDir = lib.ensureDir(path.join(outDir, 'frames'));
  const { chromium } = lib.requirePlaywright();

  const ctx = await chromium.launchPersistentContext(cfg.profileDir, {
    headless: cfg.headless === true,
    viewport: { width: cfg.windowW, height: cfg.windowH },
    args: [
      '--autoplay-policy=no-user-gesture-required',
      '--force-device-scale-factor=1',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows', '--hide-scrollbars',
      '--disable-features=Translate,MediaRouter,OptimizationHints',
      '--force-color-profile=srgb'
    ]
  });
  await ctx.addInitScript(AUDIO_INIT);

  const page = ctx.pages()[0] || await ctx.newPage();
  await page.goto(cfg.gameUrl, { waitUntil: 'load' });
  await page.waitForSelector('#game', { timeout: 20000 });
  await sleep(900);
  await page.evaluate(SUB_LAYER);
  await page.evaluate(FLASH_LAYER);

  const geo = await page.evaluate(() => {
    const c = document.getElementById('game');
    const r = c.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, bw: c.width, bh: c.height, iw: innerWidth, ih: innerHeight };
  });
  console.log('[rec] 画布:', JSON.stringify(geo));

  /* --- 起收帧：CDP 原始 screencast（不受 Playwright 25fps 节流限制） --- */
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  let capturing = true;
  cdp.on('Page.screencastFrame', async (ev) => {
    if (!capturing) return;
    const ts = (ev.metadata && ev.metadata.timestamp) ? ev.metadata.timestamp : (Date.now() / 1000);
    const file = path.join(frameDir, 'f_' + String(frames.length).padStart(5, '0') + '.jpg');
    try {
      fs.writeFileSync(file, Buffer.from(ev.data, 'base64'));
      frames.push({ file, ts });
    } catch (e) { /* 忽略单帧写失败 */ }
    try { await cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId }); } catch (e) {}
  });
  await cdp.send('Page.startScreencast', {
    format: 'jpeg', quality: cfg.quality || 90,
    maxWidth: cfg.windowW, maxHeight: cfg.windowH, everyNthFrame: 1
  });

  /* --- 同步闪光标记：必须在时间轴开始之前闪，成片时会被裁掉 --- */
  const markWall = Date.now();
  await page.evaluate(() => window.__flash && window.__flash(true));
  await sleep(150);
  await page.evaluate(() => window.__flash && window.__flash(false));

  /* --- 时间轴起点 --- */
  const timelineStartWall = Date.now();
  const timeline = cfg.timeline || { actions: [] };
  const actions = (timeline.actions || []).slice().sort((a, b) => a.t - b.t);

  const watchdog = setInterval(async () => {
    try {
      const vis = await page.evaluate(() => Array.prototype.slice
        .call(document.querySelectorAll('.screen'))
        .filter(el => getComputedStyle(el).display !== 'none')
        .map(el => el.id));
      if (vis.indexOf('pause') >= 0) {
        await page.keyboard.press('KeyP');
        console.log('[rec] 检测到自动暂停，已恢复');
      }
    } catch (e) { /* ignore */ }
  }, 500);

  for (const act of actions) {
    const wait = act.t * 1000 - (Date.now() - timelineStartWall);
    if (wait > 0) await sleep(wait);
    try {
      if (act.type === 'key') {
        if (act.mode === 'down') await page.keyboard.down(act.key);
        else if (act.mode === 'up') await page.keyboard.up(act.key);
        else await page.keyboard.press(act.key);
      } else if (act.type === 'mouse') {
        const box = await page.locator('#game').boundingBox();
        if (box) {
          await page.mouse.move(
            box.x + box.width * (act.x == null ? 0.6 : act.x),
            box.y + box.height * (act.y == null ? 0.45 : act.y)
          );
        }
      } else if (act.type === 'click') {
        const box = await page.locator('#game').boundingBox();
        if (box) await page.mouse.click(box.x + box.width * (act.x || 0.5), box.y + box.height * (act.y || 0.5));
      } else if (act.type === 'clickSel') {
        const el = page.locator(act.sel).first();
        if (await el.isVisible().catch(() => false)) {
          await el.click({ timeout: 5000 });
        }
      } else if (act.type === 'sub') {
        await page.evaluate(t => window.__setSub && window.__setSub(t), act.text || '');
      } else if (act.type === 'clearSub') {
        await page.evaluate(() => window.__setSub && window.__setSub(''));
      }
    } catch (e) {
      console.log('[rec] 动作异常（继续）:', e.message);
    }
  }

  const dur = (timeline.duration || 30) * 1000 - (Date.now() - timelineStartWall);
  if (dur > 0) await sleep(dur);
  clearInterval(watchdog);

  /* --- 取游戏原声 --- */
  let audioFile = null, audioStartWall = 0;
  try {
    const res = await page.evaluate(async () => {
      const cap = window.__cap;
      if (!cap || !cap.rec) return null;
      try { cap.rec.stop(); } catch (e) {}
      await new Promise(r => setTimeout(r, 500));
      const blob = new Blob(cap.chunks, { type: 'audio/webm' });
      const buf = await blob.arrayBuffer();
      const u8 = new Uint8Array(buf);
      let s = '';
      for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
      return { b64: btoa(s), started: cap.started, err: cap.err, bytes: u8.length, ctxs: cap.ctxs };
    });
    if (res && res.b64) {
      audioFile = path.join(outDir, 'gameaudio.webm');
      fs.writeFileSync(audioFile, Buffer.from(res.b64, 'base64'));
      audioStartWall = res.started;
      console.log('[rec] 游戏原声:', (res.bytes / 1024).toFixed(0) + ' KB, ctx=' + res.ctxs, res.err || '');
    } else {
      console.log('[rec] 没抓到游戏原声');
    }
  } catch (e) {
    console.log('[rec] 取音频失败:', e.message);
  }

  /* --- 停收帧 --- */
  capturing = false;
  try { await cdp.send('Page.stopScreencast'); } catch (e) {}
  await sleep(300);
  await ctx.close().catch(() => {});

  /* --- 写 concat 清单：按每帧真实时间戳给时长，保证帧率与墙钟一致 --- */
  let concatFile = null;
  let fps = 60;
  if (frames.length > 1) {
    concatFile = path.join(outDir, 'frames.txt');
    const lines = [];
    for (let i = 0; i < frames.length; i++) {
      const next = frames[i + 1] ? frames[i + 1].ts : frames[i].ts + (frames[i].ts - frames[i - 1].ts || 1 / 60);
      const durSec = Math.max(0.001, next - frames[i].ts);
      lines.push("file '" + frames[i].file.replace(/\\/g, '/') + "'");
      lines.push('duration ' + durSec.toFixed(6));
    }
    const span = frames[frames.length - 1].ts - frames[0].ts;
    fps = span > 0 ? (frames.length - 1) / span : 60;
    console.log('[rec] 帧数 ' + frames.length + '，跨度 ' + span.toFixed(2) + 's，实际帧率 ' + fps.toFixed(1) + ' fps');
    fs.writeFileSync(concatFile, lines.join('\n') + '\n');
  }

  return {
    frames: frames.length, frameDir, concatFile, fps,
    audioFile, audioStartWall,
    timelineStartWall, markWall,
    geo
  };
}

module.exports = { record, AUDIO_INIT, SUB_LAYER, FLASH_LAYER };
