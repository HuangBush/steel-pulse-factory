#!/usr/bin/env node
'use strict';

/*
 * smoke-douyin.js —— 抖音小游戏产物的本地冒烟测试
 *
 * 在 Node 里模拟 tt 运行环境（画布、2D 上下文、存储、触摸事件、与 rAF），
 * 加载 douyin/game.js，跑若干帧并模拟「开始 → 摇杆 → 开火 → 暂停 → 继续」，
 * 检查是否抛异常、状态是否按预期切换。
 *
 * 用法：node tools/smoke-douyin.js
 */

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const BUNDLE = path.join(ROOT, 'douyin', 'game.js');

let failed = false;
function check(name, ok, detail) {
  console.log((ok ? '  ✅ ' : '  ❌ ') + name + (detail ? '　' + detail : ''));
  if (!ok) failed = true;
}

/* ---------- 假画布 / 假 2D 上下文 ---------- */
function makeCtx() {
  const grad = { addColorStop() { } };
  const base = {
    canvas: null,
    measureText: () => ({ width: 12 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createPattern: () => ({}),
    getImageData: () => ({ data: [] }),
    putImageData() { },
    setTransform() { },
    save() { }, restore() { }, translate() { }, scale() { }, rotate() { }
  };
  return new Proxy(base, {
    get(t, k) {
      if (k in t) return t[k];
      return function () { };
    },
    set(t, k, v) { t[k] = v; return true; }
  });
}

const ctx = makeCtx();
const canvas = {
  width: 0,
  height: 0,
  getContext: () => ctx
};
// 后续 tt.createCanvas() 调用返回离屏画布（每次都是新对象，与真机一致）
function makeCanvas() {
  const c2 = makeCtx();
  const cv = { width: 0, height: 0, getContext: () => c2 };
  c2.canvas = cv;
  return cv;
}
ctx.canvas = canvas;

/* ---------- 假 tt ---------- */
function fakeParam(v) {
  return {
    value: v,
    setValueAtTime() { }, linearRampToValueAtTime() { }, exponentialRampToValueAtTime() { },
    setTargetAtTime() { }, cancelScheduledValues() { }
  };
}
function fakeNode() {
  return {
    connect(t) { return t; }, disconnect() { }, start() { }, stop() { },
    gain: fakeParam(1), frequency: fakeParam(440), Q: fakeParam(1), detune: fakeParam(0),
    playbackRate: fakeParam(1), buffer: null, loop: false, type: ''
  };
}
// 故意不实现 createDynamicsCompressor / createDelay，且节点不带 gain/frequency 等参数，
// 模拟抖音真机上「节点残缺」的最坏情况
function bareNode() {
  return { connect(t) { return t; }, disconnect() { } };
}
const fakeAC = {
  currentTime: 0,
  sampleRate: 44100,
  state: 'running',
  destination: bareNode(),
  createGain: () => bareNode(),
  createOscillator: () => bareNode(),
  createBufferSource: () => bareNode(),
  createBiquadFilter: () => bareNode(),
  createBuffer: (ch, len, rate) => ({ length: len, sampleRate: rate, getChannelData: () => new Float32Array(len) }),
  resume() { }
};

const store = new Map();
const handlers = {};
const tt = {
  getSystemInfoSync: () => ({
    windowWidth: 844, windowHeight: 390,
    screenWidth: 844, screenHeight: 390,
    pixelRatio: 3, platform: 'ios'
  }),
  createCanvas: () => makeCanvas(),
  getStorageSync: (k) => (store.has(k) ? store.get(k) : ''),
  setStorageSync: (k, v) => { store.set(k, String(v)); },
  removeStorageSync: (k) => { store.delete(k); },
  getAudioContext: () => fakeAC,
  onTouchStart: (f) => { handlers.start = f; },
  onTouchMove: (f) => { handlers.move = f; },
  onTouchEnd: (f) => { handlers.end = f; },
  onTouchCancel: (f) => { handlers.cancel = f; },
  onHide: (f) => { handlers.hide = f; }
};

/* ---------- 假 rAF ---------- */
let rafQueue = [];
let rafId = 0;
function fakeRAF(cb) { rafQueue.push(cb); return ++rafId; }
let frameNo = 0;
function pump(frames) {
  for (let i = 0; i < frames; i++) {
    const q = rafQueue;
    rafQueue = [];
    const t = (frameNo++) * 16.7;
    for (const cb of q) cb(t);
  }
}

/* ---------- 捕获运行期错误 ---------- */
const errors = [];
const origError = console.error;
console.error = (...args) => { errors.push(args.join(' ')); };

global.tt = tt;
global.requestAnimationFrame = fakeRAF;
global.__SP_CANVAS__ = canvas;

let S = null;
try {
  const src = fs.readFileSync(BUNDLE, 'utf8');
  // 产物整体包在一个 IIFE 里，测试时把内部对象挂到全局用于断言
  const patched = src.replace(/\}\)\(\);\s*$/, ';__SP_TEST__ = { S: SP_SHIM };})();');
  const factory = new Function(patched);
  global.__SP_TEST__ = null;
  factory();
  S = global.__SP_TEST__ && global.__SP_TEST__.S;
} catch (e) {
  origError('  ❌ 加载 bundle 抛出异常：' + (e && e.stack || e));
  process.exit(1);
}

console.log('── 抖音小游戏产物冒烟测试 ──');
check('bundle 加载成功', !!S);
if (!S) process.exit(1);

const view = S.view;
check('横屏视口识别', view.sw === 844 && view.sh === 390, `${view.sw}×${view.sh} @${view.pr}x`);
check('画布缓冲区铺满屏幕', canvas.width === view.bw && canvas.height === view.bh,
  `${canvas.width}×${canvas.height}`);
check('16:9 等比留边', Math.abs(view.scale - Math.min(view.bw / 960, view.bh / 540)) < 1e-6);

pump(4);
check('初始化后停在标题页', S.shownScreen() === 'titleScreen');

/* ---------- 工具：按 960×540 逻辑坐标点击 ---------- */
const vs = Math.min(view.sw / 960, view.sh / 540);
const oxc = (view.sw - 960 * vs) / 2;
const oyc = (view.sh - 540 * vs) / 2;
function tap(lx, ly, id) {
  const x = oxc + lx * vs, y = oyc + ly * vs;
  const t = { identifier: id, clientX: x, clientY: y };
  handlers.start({ changedTouches: [t] });
  handlers.end({ changedTouches: [t] });
}
function hold(lx, ly, id) {
  const x = oxc + lx * vs, y = oyc + ly * vs;
  const t = { identifier: id, clientX: x, clientY: y };
  handlers.start({ changedTouches: [t] });
  return t;
}
function move(t, lx, ly) {
  const x = oxc + lx * vs, y = oyc + ly * vs;
  handlers.move({ changedTouches: [{ identifier: t.identifier, clientX: x, clientY: y }] });
  return t;
}
function release(t) {
  handlers.end({ changedTouches: [{ identifier: t.identifier, clientX: 0, clientY: 0 }] });
}

/* ---------- 开始任务 ---------- */
tap(480, 330, 1);
pump(6);
check('点击「开始任务」进入游戏', S.bodyHas('play'), 'state=playing');

/* ---------- 摇杆 + 开火 ---------- */
const stick = hold(152, 396, 2);
pump(4);
move(stick, 90, 396);
pump(20);
release(stick);
pump(2);

const fire = hold(800, 432, 3);
pump(30);
release(fire);
pump(4);
check('摇杆与开火未抛异常', S.errorCount() === 0, 'errors=' + S.errorCount());

/* ---------- 暂停 / 继续 ---------- */
tap(916, 152, 4);
pump(4);
check('点暂停进入暂停面板', S.shownScreen() === 'pauseScreen');

tap(480, 220, 5);
pump(6);
check('点「继续游戏」回到战斗', S.shownScreen() === null && S.bodyHas('play'));

/* ---------- 再暂停 → 回到标题 ---------- */
tap(916, 152, 6);
pump(3);
tap(480, 376, 7);
pump(6);
check('「回到标题」可返回', S.shownScreen() === 'titleScreen');

/* ---------- 长跑稳定性 ---------- */
tap(480, 330, 8);
pump(420);
check('连续 7 秒运行无异常', S.errorCount() === 0, 'errors=' + S.errorCount());

const passed = !failed && errors.length === 0;
console.log('──────────────────────────────');
if (errors.length) {
  origError('⚠️ 运行期 console.error：');
  errors.slice(0, 5).forEach((e) => origError('   ' + e));
}
console.log(passed ? '✅ 冒烟测试通过' : '❌ 冒烟测试失败');
process.exit(passed ? 0 : 1);
