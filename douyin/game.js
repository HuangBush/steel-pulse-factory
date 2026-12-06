/* 本文件由 tools/build-douyin.js 生成，不要手改。
 * 源：steel-pulse-factory.html（引擎） + douyin/src/shim.js + douyin/src/ui.js
 * 重新生成：node tools/build-douyin.js
 */
(function () {
/*
 * shim.js —— 抖音小游戏运行环境适配层
 *
 * 作用：小游戏里没有 BOM / DOM，这里给《钢铁脉冲》主脚本补一份最小可用的
 * document / window / localStorage / 触摸事件路由，让原有游戏逻辑不用改。
 *
 * 约定：
 *   - 画布用 tt.createCanvas() 创建，缓冲区铺满整屏，960×540 的逻辑画布按比例居中留黑边。
 *   - 触摸事件按命中区域转发成 pointerdown / pointermove / pointerup / click，
 *     游戏原本绑在 stickZone、tJump、tFire 等元素上的监听器照常工作。
 *   - 存档走 tt.setStorageSync / getStorageSync，键名与网页版保持一致。
 */

var SP_SHIM = (function () {
  var ENV = (typeof tt !== 'undefined') ? tt : null;

  var sys = { screenWidth: 1280, screenHeight: 720, pixelRatio: 1 };
  if (ENV && ENV.getSystemInfoSync) {
    try { sys = ENV.getSystemInfoSync() || sys; } catch (e) { }
  }
  var rawW = sys.windowWidth || sys.screenWidth || 1280;
  var rawH = sys.windowHeight || sys.screenHeight || 720;
  var SW = Math.max(rawW, rawH);   // 横屏：长边为宽
  var SH = Math.min(rawW, rawH);
  var PR = Math.min(2, Math.max(1, sys.pixelRatio || 1));
  var bw = Math.round(SW * PR);
  var bh = Math.round(SH * PR);
  var scale = Math.min(bw / 960, bh / 540);
  var ox = Math.round((bw - 960 * scale) / 2);
  var oy = Math.round((bh - 540 * scale) / 2);

  var view = { sw: SW, sh: SH, pr: PR, bw: bw, bh: bh, scale: scale, ox: ox, oy: oy };

  /* ---------------- 存储 ---------------- */
  var MEM = {};
  function storageGet(k) {
    try {
      if (ENV && ENV.getStorageSync) {
        var v = ENV.getStorageSync(k);
        if (v !== undefined && v !== null && v !== '') return String(v);
        return null;
      }
    } catch (e) { }
    return (k in MEM) ? MEM[k] : null;
  }
  function storageSet(k, v) {
    MEM[k] = String(v);
    try { if (ENV && ENV.setStorageSync) ENV.setStorageSync(k, String(v)); } catch (e) { }
  }
  var localStorage = {
    getItem: function (k) { return storageGet(k); },
    setItem: function (k, v) { storageSet(k, v); },
    removeItem: function (k) {
      delete MEM[k];
      try { if (ENV && ENV.removeStorageSync) ENV.removeStorageSync(k); } catch (e) { }
    },
    clear: function () { MEM = {}; }
  };

  /* ---------------- 样式对象 ---------------- */
  function Style() { }
  Style.prototype.setProperty = function (k, v) { this[k] = v; };
  Style.prototype.getPropertyValue = function (k) { return this[k] || ''; };
  Style.prototype.removeProperty = function (k) { delete this[k]; return ''; };

  /* ---------------- 元素 ---------------- */
  var EMPTY_RECT = { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 };

  function El(tag, id) {
    this.tagName = String(tag || 'div').toUpperCase();
    this.id = id || '';
    this._cls = '';
    this.style = new Style();
    this.dataset = {};
    this.children = [];
    this.childNodes = this.children;
    this.firstChild = null;
    this.textContent = '';
    this.innerHTML = '';
    this.disabled = false;
    this.value = '';
    this.checked = false;
    this.scrollTop = 0;
    this.clientWidth = 0;
    this.clientHeight = 0;
    this._rect = null;
    this._listeners = {};
    var self = this;
    this.classList = {
      add: function () { for (var i = 0; i < arguments.length; i++) clsSet(self, arguments[i], true); },
      remove: function () { for (var i = 0; i < arguments.length; i++) clsSet(self, arguments[i], false); },
      contains: function (n) { return clsHas(self, n); },
      toggle: function (n, force) {
        var want = (force === undefined) ? !clsHas(self, n) : !!force;
        clsSet(self, n, want);
        return want;
      }
    };
  }
  function clsList(el) {
    return el._cls ? String(el._cls).split(/\s+/).filter(function (x) { return x; }) : [];
  }
  function clsSet(el, name, on) {
    if (!name) return;
    var arr = clsList(el), i = arr.indexOf(name);
    if (on && i < 0) arr.push(name);
    if (!on && i >= 0) arr.splice(i, 1);
    el._cls = arr.join(' ');
  }
  function clsHas(el, name) { return clsList(el).indexOf(name) >= 0; }

  El.prototype.addEventListener = function (type, fn) {
    if (!this._listeners[type]) this._listeners[type] = [];
    this._listeners[type].push(fn);
  };
  El.prototype.removeEventListener = function (type, fn) {
    var arr = this._listeners[type];
    if (!arr) return;
    var i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  };
  El.prototype.dispatchEvent = function (ev) {
    fireOn(this, ev && ev.type, ev || {});
    return true;
  };
  El.prototype.appendChild = function (c) {
    if (!c) return c;
    this.children.push(c);
    if (!this.firstChild) this.firstChild = c;
    return c;
  };
  El.prototype.removeChild = function (c) {
    var i = this.children.indexOf(c);
    if (i >= 0) this.children.splice(i, 1);
    this.firstChild = this.children.length ? this.children[0] : null;
    return c;
  };
  El.prototype.insertBefore = function (n) { return this.appendChild(n); };
  El.prototype.setAttribute = function (k, v) { this.dataset[k] = v; };
  El.prototype.getAttribute = function (k) {
    if (this.dataset && Object.prototype.hasOwnProperty.call(this.dataset, k)) return this.dataset[k];
    return null;
  };
  El.prototype.removeAttribute = function (k) { delete this.dataset[k]; };
  El.prototype.hasAttribute = function (k) { return Object.prototype.hasOwnProperty.call(this.dataset, k); };
  El.prototype.querySelector = function () { return null; };
  El.prototype.querySelectorAll = function () { return []; };
  El.prototype.getBoundingClientRect = function () { return this._rect || EMPTY_RECT; };
  El.prototype.setPointerCapture = function () { };
  El.prototype.releasePointerCapture = function () { };
  El.prototype.hasPointerCapture = function () { return false; };
  El.prototype.closest = function () { return null; };
  El.prototype.focus = function () { };
  El.prototype.blur = function () { };
  El.prototype.scrollIntoView = function () { };
  Object.defineProperty(El.prototype, 'className', {
    get: function () { return this._cls; },
    set: function (v) { this._cls = v == null ? '' : String(v); }
  });

  /* ---------------- 画布 ---------------- */
  function makeOffscreen() {
    if (!(ENV && ENV.createCanvas)) return null;
    var c = null;
    try { c = ENV.createCanvas(); } catch (e) { return null; }
    if (!c) return null;
    if (!c.style) c.style = new Style();
    if (!c.getBoundingClientRect) {
      c.getBoundingClientRect = function () {
        return { left: 0, top: 0, width: c.width || 0, height: c.height || 0, right: c.width || 0, bottom: c.height || 0 };
      };
    }
    if (!c.addEventListener) c.addEventListener = function () { };
    if (!c.setAttribute) c.setAttribute = function () { };
    return c;
  }

  var canvas = null;
  if (typeof __SP_CANVAS__ !== 'undefined' && __SP_CANVAS__) canvas = __SP_CANVAS__;
  else if (ENV && ENV.createCanvas) canvas = ENV.createCanvas();
  if (canvas) {
    try { canvas.width = bw; canvas.height = bh; } catch (e) { }
  }
  var rawCtx = canvas ? canvas.getContext('2d') : null;

  // 引擎默认按自己的 dpr 把 960×540 铺满缓冲区，界面层却按「居中留边」绘制，两边会错位。
  // 原生 ctx 的 setTransform 在真机上未必可写，所以这里做一层转发：只改写 setTransform，
  // 其余属性和方法原样转发，保证引擎与界面层用同一套坐标系。
  var fitScale = Math.min(bw / 960, bh / 540);
  var fitOx = Math.round((bw - 960 * fitScale) / 2);
  var fitOy = Math.round((bh - 540 * fitScale) / 2);
  var inHook = false;

  function wrapCtx(native) {
    var w = {};
    var i;
    var props = ['canvas', 'fillStyle', 'strokeStyle', 'lineWidth', 'lineCap', 'lineJoin',
      'miterLimit', 'lineDashOffset', 'font', 'textAlign', 'textBaseline', 'direction',
      'globalAlpha', 'globalCompositeOperation', 'shadowBlur', 'shadowColor',
      'shadowOffsetX', 'shadowOffsetY', 'imageSmoothingEnabled', 'imageSmoothingQuality', 'filter'];
    for (i = 0; i < props.length; i++) {
      (function (k) {
        try {
          Object.defineProperty(w, k, {
            get: function () { return native[k]; },
            set: function (v) { native[k] = v; },
            configurable: true
          });
        } catch (e) { }
      })(props[i]);
    }
    var methods = ['save', 'restore', 'scale', 'rotate', 'translate', 'transform', 'resetTransform',
      'createLinearGradient', 'createRadialGradient', 'createPattern', 'clearRect', 'fillRect',
      'strokeRect', 'beginPath', 'closePath', 'moveTo', 'lineTo', 'bezierCurveTo',
      'quadraticCurveTo', 'arc', 'arcTo', 'ellipse', 'rect', 'fill', 'stroke', 'clip',
      'isPointInPath', 'isPointInStroke', 'fillText', 'strokeText', 'measureText', 'drawImage',
      'createImageData', 'getImageData', 'putImageData', 'setLineDash', 'getLineDash'];
    for (i = 0; i < methods.length; i++) {
      (function (k) {
        if (typeof native[k] !== 'function') return;
        w[k] = function () { return native[k].apply(native, arguments); };
      })(methods[i]);
    }
    w.setTransform = function (a, b, c, d, e, f) {
      if (!inHook && b === 0 && c === 0 && e === 0 && f === 0 && a > 0 && a === d && a !== 1) {
        return native.setTransform(fitScale, 0, 0, fitScale, fitOx, fitOy);
      }
      return native.setTransform(a, b, c, d, e, f);
    };
    // 真机 canvas 偶尔缺 ellipse，缺了就用「变换 + arc」等价实现
    if (typeof native.ellipse !== 'function') {
      w.ellipse = function (x, y, rx, ry, rot, a0, a1, ccw) {
        w.save();
        w.translate(x, y);
        w.rotate(rot || 0);
        w.scale(rx > 0 ? rx : 0.0001, ry > 0 ? ry : 0.0001);
        w.arc(0, 0, 1, a0 || 0, a1 == null ? Math.PI * 2 : a1, !!ccw);
        w.restore();
      };
    }
    return w;
  }

  var ctx = rawCtx ? wrapCtx(rawCtx) : null;

  var registry = {};
  function getEl(id) {
    if (!registry[id]) registry[id] = new El('div', id);
    return registry[id];
  }
  if (canvas) {
    var gameEl = new El('canvas', 'game');
    gameEl.getContext = function () { return ctx; };
    gameEl.getBoundingClientRect = function () {
      return { left: 0, top: 0, width: SW, height: SH, right: SW, bottom: SH };
    };
    Object.defineProperty(gameEl, 'width', {
      get: function () { return canvas.width; },
      // 引擎会按自己的 dpr 改写缓冲区（会把画面拉成非等比），这里只接受等于屏幕缓冲区的值
      set: function (v) { if (Math.abs(v - bw) < 0.6) canvas.width = Math.round(v); }
    });
    Object.defineProperty(gameEl, 'height', {
      get: function () { return canvas.height; },
      set: function (v) { if (Math.abs(v - bh) < 0.6) canvas.height = Math.round(v); }
    });
    registry.game = gameEl;
  }

  /* ---------------- document / window ---------------- */
  var docListeners = {};
  var winListeners = {};

  function addToList(box, type, fn) {
    if (!box[type]) box[type] = [];
    box[type].push(fn);
  }
  function removeFromList(box, type, fn) {
    var arr = box[type];
    if (!arr) return;
    var i = arr.indexOf(fn);
    if (i >= 0) arr.splice(i, 1);
  }

  var document = {
    body: getEl('body'),
    documentElement: getEl('html'),
    fullscreenElement: null,
    hidden: false,
    getElementById: function (id) { return getEl(id); },
    createElement: function (tag) {
      if (String(tag).toLowerCase() === 'canvas') {
        var off = makeOffscreen();
        if (off) return off;
      }
      return new El(tag);
    },
    createTextNode: function (t) { var e = new El('text'); e.textContent = t; return e; },
    querySelector: function () { return null; },
    querySelectorAll: function () { return []; },
    addEventListener: function (t, f) { addToList(docListeners, t, f); },
    removeEventListener: function (t, f) { removeFromList(docListeners, t, f); },
    exitFullscreen: function () { }
  };
  document.body.classList.add('body');
  document.documentElement.style.setProperty('--stage-scale', '1');

  // 音频不要在加载阶段就碰：真机上提前创建 AudioContext 可能直接把整个游戏拉挂。
  // 这里给 window.AudioContext 挂一个惰性 getter，引擎每次 ensure() 读取时再按需创建。
  var audioCtor;

  function dummyParam(v) {
    return {
      value: v == null ? 0 : v,
      setValueAtTime: function () { return this; },
      linearRampToValueAtTime: function () { return this; },
      exponentialRampToValueAtTime: function () { return this; },
      setTargetAtTime: function () { return this; },
      cancelScheduledValues: function () { return this; }
    };
  }

  // 真机缺少某个音频节点时，用「真实 GainNode + 哑参数」顶替：
  // 这样 connect 仍然走原生图，只是该节点的效果被旁路，不会抛异常也不会完全没声。
  function fallbackNode(a) {
    var node = null;
    try { if (a && typeof a.createGain === 'function') node = a.createGain(); } catch (e) { node = null; }
    if (!node) {
      node = {
        connect: function (t) { return t; },
        disconnect: function () { },
        gain: dummyParam(1)
      };
    }
    if (!node.frequency) node.frequency = dummyParam(440);
    if (!node.detune) node.detune = dummyParam(0);
    if (!node.Q) node.Q = dummyParam(1);
    if (!node.threshold) node.threshold = dummyParam(-24);
    if (!node.knee) node.knee = dummyParam(30);
    if (!node.ratio) node.ratio = dummyParam(12);
    if (!node.attack) node.attack = dummyParam(0.003);
    if (!node.release) node.release = dummyParam(0.25);
    if (!node.delayTime) node.delayTime = dummyParam(0);
    if (!node.playbackRate) node.playbackRate = dummyParam(1);
    node.buffer = null;
    node.loop = false;
    node.type = '';
    if (!node.start) node.start = function () { };
    if (!node.stop) node.stop = function () { };
    return node;
  }

  // 真机返回的音频节点可能连 AudioParam 都没挂（gain/frequency 为 undefined），
  // 这里统一补一层：缺什么参数就补哑参数，缺 start/stop 就补空函数。
  function normalizeNode(n, a) {
    if (!n) return fallbackNode(a);
    var params = ['gain', 'frequency', 'detune', 'Q', 'threshold', 'knee', 'ratio', 'attack', 'release', 'delayTime', 'playbackRate'];
    for (var i = 0; i < params.length; i++) {
      var k = params[i], v = null;
      try { v = n[k]; } catch (e) { v = null; }
      if (!v || typeof v !== 'object' || typeof v.value === 'undefined') {
        var def = (k === 'frequency') ? 440 : (k === 'Q' ? 1 : 0);
        try { n[k] = dummyParam(def); } catch (e) { }
      }
    }
    if (typeof n.start !== 'function') { try { n.start = function () { }; } catch (e) { } }
    if (typeof n.stop !== 'function') { try { n.stop = function () { }; } catch (e) { } }
    if (typeof n.disconnect !== 'function') { try { n.disconnect = function () { }; } catch (e) { } }
    if (typeof n.connect !== 'function') {
      return fallbackNode(a);
    }
    return n;
  }

  // 抖音真机的 WebAudio 只实现了部分节点（例如缺 createDynamicsCompressor），
  // 这里包一层：有原生实现就用原生，没有就用等价替代，保证引擎的音频初始化链路不炸。
  function compatAudio(a) {
    var f = {
      destination: null,
      resume: function () { try { if (a && a.resume) a.resume(); } catch (e) { } },
      suspend: function () { try { if (a && a.suspend) a.suspend(); } catch (e) { } }
    };
    Object.defineProperty(f, 'currentTime', {
      get: function () { try { return (a && a.currentTime) || 0; } catch (e) { return 0; } }
    });
    Object.defineProperty(f, 'sampleRate', {
      get: function () { try { return (a && a.sampleRate) || 44100; } catch (e) { return 44100; } }
    });
    Object.defineProperty(f, 'state', {
      get: function () { try { return (a && a.state) || 'running'; } catch (e) { return 'running'; } }
    });
    ['createGain', 'createOscillator', 'createBufferSource', 'createBiquadFilter',
      'createDynamicsCompressor', 'createDelay'].forEach(function (k) {
        f[k] = function (arg) {
          var n = null;
          try {
            if (a && typeof a[k] === 'function') n = a[k](arg);
          } catch (e) { n = null; }
          return normalizeNode(n, a);
        };
      });
    f.createBuffer = function (ch, len, rate) {
      try {
        if (a && typeof a.createBuffer === 'function') return a.createBuffer(ch, len, rate);
      } catch (e) { }
      var n = Math.max(1, len | 0);
      var data = new Float32Array(n);
      return { length: n, sampleRate: rate || 44100, getChannelData: function () { return data; } };
    };
    try { f.destination = (a && a.destination) || fallbackNode(a); } catch (e) { f.destination = fallbackNode(a); }
    return f;
  }

  function getAudioCtor() {
    if (audioCtor !== undefined) return audioCtor;
    audioCtor = null;
    if (ENV && ENV.getAudioContext) {
      try {
        var a = ENV.getAudioContext();
        if (a && typeof a.createGain === 'function') {
          audioCtor = function () { return compatAudio(a); };
        }
      } catch (e) { audioCtor = null; }
    } else if (typeof AudioContext !== 'undefined' && AudioContext) {
      audioCtor = AudioContext;
    }
    return audioCtor;
  }

  var window = {
    innerWidth: SW,
    innerHeight: SH,
    devicePixelRatio: PR,
    ontouchstart: null,
    webkitAudioContext: null,
    ART_PACK: {},
    addEventListener: function (t, f) { addToList(winListeners, t, f); },
    removeEventListener: function (t, f) { removeFromList(winListeners, t, f); },
    requestAnimationFrame: null
  };
  Object.defineProperty(window, 'AudioContext', {
    get: function () { return getAudioCtor(); },
    configurable: true
  });
  window.SP_VIEW = view;
  var navigator = { maxTouchPoints: 5, vibrate: function () { }, userAgent: 'tt-minigame', platform: 'douyin' };
  var screen = {};

  /* ---------------- 帧循环包装 ---------------- */
  // 注意：本文件末尾会声明 var requestAnimationFrame，所以这里必须从全局对象取原生实现，
  // 不能直接用裸标识符（会被提升成 undefined）。
  var ROOT = (typeof GameGlobal !== 'undefined') ? GameGlobal
    : ((typeof globalThis !== 'undefined') ? globalThis : this);
  var nativeRAF = (ROOT && typeof ROOT.requestAnimationFrame === 'function')
    ? function (cb) { return ROOT.requestAnimationFrame(cb); }
    : function (cb) { return setTimeout(function () { cb(Date.now()); }, 16); };
  var hooks = { pre: null, post: null };
  function rafWrap(cb) {
    return nativeRAF(function (t) {
      inHook = true;
      if (hooks.pre) { try { hooks.pre(t); } catch (e) { reportError(e); } }
      inHook = false;
      try { cb(t); } catch (e) { reportError(e); }
      inHook = true;
      if (hooks.post) { try { hooks.post(t); } catch (e) { reportError(e); } }
      inHook = false;
      drawFatal();
    });
  }
  window.requestAnimationFrame = rafWrap;

  var errCount = 0;
  var fatalMsg = '';
  var fatalStack = [];
  function reportError(e) {
    errCount++;
    var msg = '';
    try { msg = String(e && (e.message || e)); } catch (e2) { msg = 'unknown'; }
    if (!fatalMsg) fatalMsg = msg;
    if (!fatalStack.length) {
      try {
        var raw = String((e && e.stack) || '');
        fatalStack = raw.split('\n')
          .map(function (s) { return s.trim(); })
          .filter(function (s) { return s.indexOf('at ') === 0; })
          .slice(0, 4)
          .map(function (s) { return s.replace(/https?:\/\/[^\s)]+/g, '').slice(0, 76); });
      } catch (e3) { }
    }
    if (errCount <= 3 || errCount % 120 === 0) {
      try { console.error('[STEEL PULSE] 运行异常', e && (e.stack || e.message || e)); } catch (e2) { }
    }
  }

  // 把错误直接画到画布上：真机上看不到 console，这是唯一的现场证据
  function drawFatal() {
    if (!ctx || !fatalMsg) return;
    try {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      var pad = Math.round(view.bh * 0.05);
      var fs = Math.max(13, Math.round(view.bh / 30));
      var lines = [];
      var msg = '运行错误: ' + fatalMsg;
      var perLine = Math.max(24, Math.floor((view.bw - pad * 2) / (fs * 0.58)));
      while (msg.length && lines.length < 2) {
        lines.push(msg.slice(0, perLine));
        msg = msg.slice(perLine);
      }
      var frames = fatalStack.slice(0, 4);
      var boxH = pad * 0.8 + lines.length * fs * 1.35 + frames.length * fs * 1.15 + pad;

      ctx.fillStyle = 'rgba(120,10,18,0.94)';
      ctx.fillRect(0, 0, view.bw, boxH);
      ctx.fillStyle = '#ffe3e3';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      var y = pad * 0.6;
      ctx.font = 'bold ' + fs + 'px sans-serif';
      for (var i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], pad, y);
        y += fs * 1.35;
      }
      ctx.font = Math.round(fs * 0.78) + 'px sans-serif';
      ctx.fillStyle = 'rgba(255,210,210,0.92)';
      for (var j = 0; j < frames.length; j++) {
        ctx.fillText(frames[j], pad, y);
        y += fs * 1.15;
      }
      ctx.fillStyle = 'rgba(255,235,235,0.75)';
      ctx.font = Math.round(fs * 0.72) + 'px sans-serif';
      ctx.fillText('errors=' + errCount + '  ' + view.sw + 'x' + view.sh + ' pr=' + view.pr, pad, y);
      ctx.textBaseline = 'alphabetic';
    } catch (e) { }
  }

  /* ---------------- 触摸路由 ---------------- */
  var hits = [];              // 当前帧可命中的区域
  var byTouch = {};           // touchId -> hit（按住类）
  var pendingClick = {};      // touchId -> hit（点击类）

  function setHits(list) {
    hits = list || [];
    // 把命中区域的屏幕矩形同步给对应元素：引擎的摇杆逻辑靠 getBoundingClientRect 算位移中心，
    // 没有真实矩形时它会退化成「永远满量程」，角色会一直朝一个方向跑。
    for (var i = 0; i < hits.length; i++) {
      var h = hits[i];
      if (!h || !h.id) continue;
      var el = getEl(h.id);
      el._rect = { left: h.x, top: h.y, width: h.w, height: h.h, right: h.x + h.w, bottom: h.y + h.h };
    }
  }

  function inside(h, x, y) {
    return x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h;
  }
  function pick(x, y) {
    for (var i = hits.length - 1; i >= 0; i--) {
      if (inside(hits[i], x, y)) return hits[i];
    }
    return null;
  }
  function fireOn(el, type, src) {
    var arr = el && el._listeners && el._listeners[type];
    var ev = {
      type: type,
      target: el,
      currentTarget: el,
      clientX: src.clientX || 0,
      clientY: src.clientY || 0,
      pointerId: src.pointerId == null ? 0 : src.pointerId,
      button: 0,
      cancelable: true,
      defaultPrevented: false,
      preventDefault: function () { this.defaultPrevented = true; },
      stopPropagation: function () { }
    };
    if (arr) {
      for (var i = 0; i < arr.length; i++) {
        try { arr[i].call(el, ev); } catch (e) { reportError(e); }
      }
    }
    return ev;
  }
  function fireById(id, type, src) {
    var el = getEl(id);
    var ev = fireOn(el, type, src || {});
    // 冒泡到 document / window 上的同名监听器
    var box = (type === 'pointerdown' || type === 'pointerup' || type === 'pointermove')
      ? docListeners : winListeners;
    var arr = box[type];
    if (arr) {
      var copy = arr.slice();
      for (var i = 0; i < copy.length; i++) {
        try { copy[i].call(document, ev); } catch (e) { reportError(e); }
      }
    }
    return ev;
  }

  function onTouchStart(e) {
    var list = (e && (e.changedTouches || e.touches)) || [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var h = pick(t.clientX, t.clientY);
      if (!h) continue;
      if (h.mode === 'click') {
        pendingClick[t.identifier] = { hit: h, x: t.clientX, y: t.clientY };
      } else {
        h.lastX = t.clientX; h.lastY = t.clientY; h.down = true;
        byTouch[t.identifier] = h;
        fireById(h.id, 'pointerdown', { clientX: t.clientX, clientY: t.clientY, pointerId: t.identifier });
      }
    }
  }
  function onTouchMove(e) {
    var list = (e && (e.changedTouches || e.touches)) || [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var h = byTouch[t.identifier];
      if (!h) continue;
      h.lastX = t.clientX; h.lastY = t.clientY;
      fireById(h.id, 'pointermove', { clientX: t.clientX, clientY: t.clientY, pointerId: t.identifier });
    }
  }
  function onTouchEnd(e) {
    var list = (e && (e.changedTouches || e.touches)) || [];
    for (var i = 0; i < list.length; i++) {
      var t = list[i];
      var pc = pendingClick[t.identifier];
      if (pc) {
        delete pendingClick[t.identifier];
        var moved = Math.abs(t.clientX - pc.x) + Math.abs(t.clientY - pc.y);
        var here = pick(pc.x, pc.y);
        if (moved < 46 && here && here.id === pc.hit.id) {
          fireById(pc.hit.id, 'click', { clientX: t.clientX, clientY: t.clientY, pointerId: t.identifier });
        }
      }
      var h = byTouch[t.identifier];
      if (h) {
        delete byTouch[t.identifier];
        h.down = false;
        fireById(h.id, 'pointerup', { clientX: t.clientX, clientY: t.clientY, pointerId: t.identifier });
      }
    }
  }

  if (ENV && ENV.onTouchStart) {
    ENV.onTouchStart(onTouchStart);
    ENV.onTouchMove(onTouchMove);
    ENV.onTouchEnd(onTouchEnd);
    if (ENV.onTouchCancel) ENV.onTouchCancel(onTouchEnd);
  }
  if (ENV && ENV.onHide) {
    ENV.onHide(function () {
      var ev = { type: 'blur', preventDefault: function () { }, stopPropagation: function () { } };
      var arr = winListeners.blur;
      if (arr) for (var i = 0; i < arr.length; i++) { try { arr[i].call(window, ev); } catch (e) { } }
    });
  }

  /* ---------------- 对外接口 ---------------- */
  var SCREEN_IDS = ['titleScreen', 'pauseScreen', 'clearScreen', 'overScreen', 'victoryScreen',
    'charScreen', 'fusionScreen', 'saveScreen', 'shopScreen', 'statsScreen', 'settingsScreen', 'galleryScreen'];

  // 跳过网页版的新手引导浮层（那是 HTML 面板，小游戏里没有）
  if (storageGet('steelPulseTutV1') !== '1') storageSet('steelPulseTutV1', '1');

  return {
    env: ENV,
    view: view,
    canvas: canvas,
    ctx: ctx,
    document: document,
    window: window,
    navigator: navigator,
    screen: screen,
    localStorage: localStorage,
    requestAnimationFrame: rafWrap,
    setHooks: function (pre, post) { hooks.pre = pre; hooks.post = post; },
    setHits: setHits,
    fireClick: function (id) { fireById(id, 'click', { clientX: 0, clientY: 0, pointerId: 0 }); },
    bodyHas: function (c) { return clsHas(document.body, c); },
    shownScreen: function () {
      for (var i = 0; i < SCREEN_IDS.length; i++) {
        if (clsHas(getEl(SCREEN_IDS[i]), 'show')) return SCREEN_IDS[i];
      }
      return null;
    },
    pointerPos: function (id) {
      var el = registry[id];
      if (!el || !el.down) return null;
      return { x: el.lastX, y: el.lastY };
    },
    errorCount: function () { return errCount; },
    reportFatal: function (e) { reportError(e); drawFatal(); }
  };
})();

/* 让主脚本里的裸标识符解析到适配层 */
var window = SP_SHIM.window;
var document = SP_SHIM.document;
var navigator = SP_SHIM.navigator;
var screen = SP_SHIM.screen;
var localStorage = SP_SHIM.localStorage;
var requestAnimationFrame = SP_SHIM.requestAnimationFrame;


try {
/*
 * ui.js —— 小游戏版界面层（Canvas 重绘替代网页版 HTML 面板）
 *
 * 网页版的标题 / 暂停 / 结算等面板是 HTML + CSS，小游戏没有 DOM，
 * 这里用 Canvas 重画核心几屏，并通过适配层“点击”原按钮元素，
 * 让游戏自己的状态机（startRun / togglePause / retryLevel …）照常工作。
 */

(function () {
  var S = SP_SHIM;
  var ctx = S.ctx;
  var view = S.view;
  var PR = view.pr;

  var W = 960, H = 540;

  // 逻辑画布在屏幕上的映射（CSS 像素）
  var vs = Math.min(view.sw / W, view.sh / H);
  var oxc = (view.sw - W * vs) / 2;
  var oyc = (view.sh - H * vs) / 2;

  var COLOR = {
    bg: 'rgba(4,10,16,0.78)',
    panel: 'rgba(9,24,34,0.94)',
    panelEdge: 'rgba(90,200,235,0.45)',
    text: '#e9ffff',
    sub: 'rgba(180,215,230,0.78)',
    accent: '#8fe6ff',
    accent2: '#4ff0c8',
    warm: '#ffd166',
    btn: 'rgba(14,46,62,0.92)',
    btnDown: 'rgba(42,130,165,0.96)'
  };

  /* ---------------- 基础绘制 ---------------- */
  function roundRect(x, y, w, h, r) {
    var rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function fillRound(x, y, w, h, r, fill, edge) {
    roundRect(x, y, w, h, r);
    ctx.fillStyle = fill;
    ctx.fill();
    if (edge) {
      ctx.strokeStyle = edge;
      ctx.lineWidth = 1.6;
      roundRect(x, y, w, h, r);
      ctx.stroke();
    }
  }

  function text(str, x, y, size, color, align, weight) {
    ctx.font = (weight || 700) + ' ' + size + 'px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillStyle = color;
    ctx.textAlign = align || 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(str, x, y);
    ctx.textAlign = 'left';
  }

  function circle(x, y, r, fill, edge) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (edge) { ctx.strokeStyle = edge; ctx.lineWidth = 1.8; ctx.stroke(); }
  }

  /* ---------------- 命中区域 ---------------- */
  var regions = [];
  function hit(id, mode, x, y, w, h) {
    regions.push({
      id: id, mode: mode,
      x: oxc + x * vs, y: oyc + y * vs,
      w: w * vs, h: h * vs
    });
  }
  function toLocal(cssX, cssY) {
    return { x: (cssX - oxc) / vs, y: (cssY - oyc) / vs };
  }

  /* ---------------- 按钮 ---------------- */
  function button(id, label, sub, cx, cy, w, h) {
    var x = cx - w / 2, y = cy - h / 2;
    fillRound(x, y, w, h, 14, COLOR.btn, COLOR.panelEdge);
    text(label, cx, cy + (sub ? -7 : 0), 26, COLOR.text, 'center', 700);
    if (sub) text(sub, cx, cy + 18, 14, COLOR.sub, 'center', 500);
    hit(id, 'click', x, y, w, h);
  }

  function panelBox(x, y, w, h, titleText, subText) {
    ctx.fillStyle = COLOR.bg;
    ctx.fillRect(0, 0, W, H);
    fillRound(x, y, w, h, 22, COLOR.panel, COLOR.panelEdge);
    if (titleText) text(titleText, x + w / 2, y + 56, 40, COLOR.text, 'center', 800);
    if (subText) text(subText, x + w / 2, y + 96, 16, COLOR.sub, 'center', 500);
  }

  /* ---------------- 各屏 ---------------- */
  function drawTitle() {
    ctx.fillStyle = 'rgba(3,8,13,0.74)';
    ctx.fillRect(0, 0, W, H);

    // 标题
    ctx.save();
    ctx.shadowColor = 'rgba(79,240,200,0.55)';
    ctx.shadowBlur = 26;
    text('钢 铁 脉 冲', W / 2, 168, 62, '#eaffff', 'center', 900);
    ctx.restore();
    text('S T E E L   P U L S E', W / 2, 214, 18, COLOR.accent, 'center', 600);
    text('v2.2 · 抖音小游戏试玩版', W / 2, 246, 15, COLOR.sub, 'center', 500);

    button('startBtn', '开始任务', '20 关 · 4 个 BOSS · 武器融合', W / 2, 330, 360, 76);

    text('左手摇杆移动 · 右手 开火 / 跳跃 / 换枪', W / 2, 424, 15, COLOR.sub, 'center', 500);
    text('右上角信息栏下方 Ⅱ 暂停', W / 2, 448, 15, 'rgba(160,200,215,0.62)', 'center', 500);
  }

  function drawPause() {
    panelBox(230, 82, 500, 380, '已 暂 停', '世界已冻结');
    button('resumeBtn', '继续游戏', '', W / 2, 220, 340, 62);
    button('pauseRestartBtn', '重打本关', '', W / 2, 298, 340, 62);
    button('pauseQuitBtn', '回到标题', '', W / 2, 376, 340, 62);
  }

  function drawOver() {
    panelBox(230, 82, 500, 380, '任 务 失 败', 'BOLT-7 机体停摆');
    button('retryBtn', '重试本关', '', W / 2, 240, 340, 62);
    button('overQuitBtn', '回到标题', '', W / 2, 322, 340, 62);
  }

  function drawClear() {
    panelBox(230, 82, 500, 380, '区 域 突 破', '出口已开启');
    button('nextBtn', '下一关', '', W / 2, 240, 340, 62);
    button('clearQuitBtn', '回到标题', '', W / 2, 322, 340, 62);
  }

  function drawVictory() {
    panelBox(210, 72, 540, 400, '逃 离 成 功', 'BOLT-7 冲出工厂');
    button('againBtn', '再来一次', '', W / 2, 240, 340, 62);
    button('victoryQuitBtn', '回到标题', '', W / 2, 322, 340, 62);
  }

  var BACK_OF = {
    charScreen: 'charBack', fusionScreen: 'fusionBack', shopScreen: 'shopBack',
    saveScreen: 'saveBack', statsScreen: 'statsBack', galleryScreen: 'galleryBack',
    settingsScreen: 'settingsBack'
  };
  function drawUnsupported(scr) {
    ctx.fillStyle = COLOR.bg;
    ctx.fillRect(0, 0, W, H);
    fillRound(230, 150, 500, 240, 22, COLOR.panel, COLOR.panelEdge);
    text('此面板暂未适配小游戏', W / 2, 230, 28, COLOR.text, 'center', 700);
    text('请回到游戏继续游玩', W / 2, 268, 16, COLOR.sub, 'center', 500);
    var back = BACK_OF[scr];
    if (back) button(back, '返回', '', W / 2, 336, 240, 58);
  }

  /* ---------------- 游戏内触摸控件 ---------------- */
  var STICK = { x: 152, y: 396, r: 112 };
  var BTN = {
    fire: { x: 800, y: 432, r: 78, label: '火力' },
    jump: { x: 892, y: 296, r: 64, label: '跳跃' },
    swap: { x: 706, y: 296, r: 52, label: '换枪' }
  };

  function drawControls() {
    var pos = S.pointerPos('stickZone');

    // 摇杆底盘
    circle(STICK.x, STICK.y, STICK.r, 'rgba(30,90,120,0.22)', 'rgba(90,200,235,0.35)');
    circle(STICK.x, STICK.y, STICK.r * 0.62, 'rgba(10,30,42,0.26)', 'rgba(90,200,235,0.18)');
    hit('stickZone', 'pointer', STICK.x - STICK.r, STICK.y - STICK.r, STICK.r * 2, STICK.r * 2);

    // 摇杆头
    var kx = STICK.x, ky = STICK.y;
    if (pos) {
      var lp = toLocal(pos.x, pos.y);
      var dx = lp.x - STICK.x, dy = lp.y - STICK.y;
      var len = Math.sqrt(dx * dx + dy * dy);
      var max = STICK.r * 0.56;
      if (len > max) { dx = dx / len * max; dy = dy / len * max; }
      kx += dx; ky += dy;
    }
    circle(kx, ky, STICK.r * 0.34, 'rgba(120,225,255,0.55)', 'rgba(190,250,255,0.85)');

    // 右侧按钮
    drawActionBtn('tFire', BTN.fire);
    drawActionBtn('tJump', BTN.jump);
    drawActionBtn('tSwap', BTN.swap);

    // 暂停（避开右上角 HUD 的关卡与计时信息）
    var px = 916, py = 152, pr = 30;
    circle(px, py, pr, 'rgba(12,40,56,0.66)', 'rgba(90,200,235,0.5)');
    text('Ⅱ', px, py + 1, 22, '#bff3ff', 'center', 800);
    hit('tPause', 'click', px - pr, py - pr, pr * 2, pr * 2);
  }

  function drawActionBtn(id, b) {
    circle(b.x, b.y, b.r, 'rgba(12,40,56,0.72)', 'rgba(90,200,235,0.45)');
    circle(b.x, b.y, b.r * 0.66, 'rgba(24,74,96,0.5)', null);
    text(b.label, b.x, b.y, Math.round(b.r * 0.42), '#bff3ff', 'center', 700);
    hit(id, 'pointer', b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
  }

  /* ---------------- 每帧绘制 ---------------- */
  function draw() {
    if (!ctx) return;
    regions = [];

    ctx.setTransform(PR, 0, 0, PR, 0, 0);
    ctx.save();
    ctx.translate(oxc, oyc);
    ctx.scale(vs, vs);

    var scr = S.shownScreen();
    if (scr === 'titleScreen') drawTitle();
    else if (scr === 'pauseScreen') drawPause();
    else if (scr === 'overScreen') drawOver();
    else if (scr === 'clearScreen') drawClear();
    else if (scr === 'victoryScreen') drawVictory();
    else if (scr) drawUnsupported(scr);

    if (S.bodyHas('play') && !scr) drawControls();

    ctx.restore();
    S.setHits(regions);
  }

  function clearFrame() {
    if (!ctx) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#04070b';
    ctx.fillRect(0, 0, view.bw, view.bh);
  }

  S.setHooks(clearFrame, draw);
})();


/* ===== 以下为网页版引擎原文（仅两处渲染适配点已替换） ===== */

(function(){
'use strict';

/* ============================================================
   0. 工具
   ============================================================ */
var TAU = Math.PI*2;
function clamp(v,a,b){ return v<a?a:(v>b?b:v); }
function rand(a,b){ return a + Math.random()*(b-a); }
function overlap(a,b){ return a.x<b.x+b.w && a.x+a.w>b.x && a.y<b.y+b.h && a.y+a.h>b.y; }
function dist(x1,y1,x2,y2){ var dx=x2-x1, dy=y2-y1; return Math.sqrt(dx*dx+dy*dy); }
function circleRect(cx,cy,r,R){
  var nx = clamp(cx, R.x, R.x+R.w), ny = clamp(cy, R.y, R.y+R.h);
  var dx = cx-nx, dy = cy-ny;
  return dx*dx+dy*dy <= r*r;
}
function mulberry32(a){
  return function(){
    a |= 0; a = a + 0x6D2B79F5 | 0;
    var t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0)/4294967296;
  };
}
function midiFreq(n){ return 440*Math.pow(2,(n-69)/12); }

/* ============================================================
   1. 画布
   ============================================================ */
var canvas = document.getElementById('game');
var ctx = canvas.getContext('2d');
var stageEl = document.getElementById('stage');
var W = 960, H = 540, GY = 480;
var FONT_UI = '"Segoe UI","Microsoft YaHei",system-ui,-apple-system,sans-serif';
var dpr = 1;
/* 手机端降载开关：低特效、粒子上限、DPR 上限 */
var PERF = {lowFx:false, maxParticles:800, maxEffects:60, maxTexts:40};
function fit(){
  var s = Math.max(0.42, Math.min((window.innerWidth-22)/W, (window.innerHeight-22)/H));
  var uiS = s >= 1 ? Math.max(1, s*0.84) : s;
  stageEl.style.width = Math.round(W*s)+'px';
  stageEl.style.height = Math.round(H*s)+'px';
  stageEl.style.setProperty('--stage-scale', String(s));
  stageEl.style.setProperty('--ui-stage-scale', String(uiS));
  stageEl.style.setProperty('--screen-w', String(W*s/uiS)+'px');
  stageEl.style.setProperty('--screen-h', String(H*s/uiS)+'px');
  /* 面板布局按舞台实际显示比例切换：内部宽度恒定约 960，媒体查询不可靠 */
  var dockMode = s >= 1.02 ? 'stage-wide' : (s >= 0.55 ? 'stage-compact' : 'stage-narrow');
  stageEl.classList.remove('stage-wide','stage-compact','stage-narrow');
  stageEl.classList.add(dockMode);
  // 画布按实际显示尺寸渲染；只按 devicePixelRatio 会在 1920 窗口被拉伸发糊
  var touchish = ('ontouchstart' in window) ||
    (typeof navigator !== 'undefined' && (navigator.maxTouchPoints || 0) > 0);
  // 手机 DPR 常见 3，按 3 倍渲染 460 万像素会明显掉帧；触屏上限 1.6
  dpr = Math.min(touchish ? 1.6 : 4, Math.max(window.devicePixelRatio || 1, s));
  canvas.width = window.SP_VIEW.bw; canvas.height = window.SP_VIEW.bh;
}
window.addEventListener('resize', fit);
document.addEventListener('fullscreenchange', fit);
fit();

function rrect(x,y,w,h,r){
  var rr = Math.min(r,w/2,h/2);
  ctx.beginPath();
  ctx.moveTo(x+rr,y);
  ctx.arcTo(x+w,y,x+w,y+h,rr);
  ctx.arcTo(x+w,y+h,x,y+h,rr);
  ctx.arcTo(x,y+h,x,y,rr);
  ctx.arcTo(x,y,x+w,y,rr);
  ctx.closePath();
}
function glowCircle(x,y,r,color,alpha){
  ctx.globalAlpha = alpha===undefined?1:alpha;
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x,y,r,0,TAU); ctx.fill();
  ctx.globalAlpha = 1;
}
function softGlow(x,y,r,inner,outer){
  if(PERF.lowFx){
    ctx.globalAlpha = 0.6; ctx.fillStyle = inner;
    ctx.beginPath(); ctx.arc(x,y,Math.max(1,r),0,TAU); ctx.fill();
    ctx.globalAlpha = 1;
    return;
  }
  var g = ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));
  g.addColorStop(0, inner);
  g.addColorStop(0.55, inner);
  g.addColorStop(1, outer || 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x,y,Math.max(1,r),0,TAU); ctx.fill();
}
function lg3(x0,y0,x1,y1,c0,c1,c2){
  var g = ctx.createLinearGradient(x0,y0,x1,y1);
  g.addColorStop(0,c0);
  if(c2){ g.addColorStop(0.52,c1); g.addColorStop(1,c2); }
  else g.addColorStop(1,c1);
  return g;
}
function rg(x,y,r,c0,c1,c2){
  var g = ctx.createRadialGradient(x,y,0,x,y,Math.max(1,r));
  g.addColorStop(0,c0);
  if(c1) g.addColorStop(0.55,c1);
  g.addColorStop(1,c2 || 'rgba(0,0,0,0)');
  return g;
}
function vplate(x,y,w,h,r,c0,c1,c2,edge){
  rrect(x,y,w,h,r);
  ctx.fillStyle = lg3(x,y,x,y+h,c0,c1,c2);
  ctx.fill();
  if(edge){ ctx.strokeStyle = edge; ctx.lineWidth = 1.3; rrect(x,y,w,h,r); ctx.stroke(); }
}
function hplate(x,y,w,h,r,c0,c1,c2,edge){
  rrect(x,y,w,h,r);
  ctx.fillStyle = lg3(x,y,x+w,y,c0,c1,c2);
  ctx.fill();
  if(edge){ ctx.strokeStyle = edge; ctx.lineWidth = 1.3; rrect(x,y,w,h,r); ctx.stroke(); }
}
function rimTop(x,y,w,h,r,col){
  ctx.strokeStyle = col || 'rgba(205,240,255,.32)';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.moveTo(x+r,y+0.7); ctx.lineTo(x+w-r,y+0.7); ctx.stroke();
}
function metalCyl(x,y0,y1,w,c0,c1,c2){
  rrect(x,y0,w,y1-y0,w/2);
  ctx.fillStyle = lg3(x,y0,x+w,y0,c0,c1,c2);
  ctx.fill();
}

/* ============================================================
   2. 输入
   ============================================================ */
var keys = Object.create(null);
var PREVENT = {Space:1,ArrowLeft:1,ArrowRight:1,ArrowUp:1,ArrowDown:1,KeyJ:1,KeyQ:1,KeyE:1,KeyR:1,KeyP:1,KeyS:1,KeyW:1,KeyA:1,KeyD:1,KeyF:1,KeyZ:1,KeyX:1,KeyC:1,ShiftLeft:1,ShiftRight:1};
var jumpBuffer = 0, jumpHeld = false;
var mouse = {x:W*0.7, y:H*0.5, down:false, active:false};
var SET_KEY = 'steelPulseSetV1';
var BIND_CANON = {left:'KeyA',right:'KeyD',jump:'Space',fire:'KeyJ',interact:'KeyF',pause:'KeyP'};
var BIND_DEFS = [
  ['left','左移'],['right','右移'],['jump','跳跃'],['fire','开火'],['interact','交互/拾取'],['pause','暂停']
];
var SET = {
  autoPickup:false, shake:false, music:true, sfx:true, uiScale:1, shakeMig:true,
  binds:{left:'KeyA',right:'KeyD',jump:'Space',fire:'KeyJ',interact:'KeyF',pause:'KeyP'}
};
var captureBind = null, settingsFrom = 'title';
function loadSettings(){
  try{
    var raw = localStorage.getItem(SET_KEY);
    if(raw){
      var o = JSON.parse(raw);
      if(o && typeof o === 'object'){
        if(typeof o.autoPickup === 'boolean') SET.autoPickup = o.autoPickup;
        if(typeof o.shake === 'boolean') SET.shake = (o.shakeMig === true) ? o.shake : false;
        if(typeof o.music === 'boolean') SET.music = o.music;
        if(typeof o.sfx === 'boolean') SET.sfx = o.sfx;
        if(typeof o.uiScale === 'number') SET.uiScale = clamp(o.uiScale,0.9,1.3);
        if(o.binds) for(var k in BIND_CANON) if(typeof o.binds[k] === 'string') SET.binds[k] = o.binds[k];
      }
    }
  }catch(err){}
}
function saveSettings(){
  try{ localStorage.setItem(SET_KEY, JSON.stringify(SET)); }catch(err){}
}
function applySettings(){
  if(typeof BGM !== 'undefined' && BGM.setMuted) BGM.setMuted(!SET.music);
  if(typeof SFX !== 'undefined' && SFX.setMuted) SFX.setMuted(!SET.sfx);
  document.documentElement.style.setProperty('--ui-scale', String(SET.uiScale));
}
function canonicalKey(code){
  for(var k in SET.binds){ if(SET.binds[k] === code) return BIND_CANON[k]; }
  if(code === 'ShiftRight') return 'ShiftLeft';
  return code;
}
function bindLabel(code){
  return String(code||'').replace('Key','').replace('Digit','').replace('Arrow','方向·')
    .replace('Space','空格').replace('ShiftLeft','左Shift').replace('ShiftRight','右Shift')
    .replace('ControlLeft','左Ctrl').replace('ControlRight','右Ctrl');
}
function renderSettings(){
  var host = document.getElementById('settingsBody');
  if(!host) return;
  var h = '<div class="setRow"><div class="setLabel"><b>自动拾取装备</b><span>靠近地面装备时自动吸收，不用手动踩上去</span></div>'
    + '<button data-toggle="autoPickup" class="'+(SET.autoPickup?'on':'')+'">'+(SET.autoPickup?'已开启':'已关闭')+'</button></div>'
    + '<div class="setRow"><div class="setLabel"><b>屏幕震动</b><span>关闭后受击、开火、爆炸都不再抖屏</span></div>'
    + '<button data-toggle="shake" class="'+(SET.shake?'on':'')+'">'+(SET.shake?'已开启':'已关闭')+'</button></div>'
    + '<div class="setRow"><div class="setLabel"><b>背景音乐</b><span>程序化 BGM，关闭后保留音效</span></div>'
    + '<button data-toggle="music" class="'+(SET.music?'on':'')+'">'+(SET.music?'播放中':'已关闭')+'</button></div>'
    + '<div class="setRow"><div class="setLabel"><b>音效</b><span>射击、受击、拾取与机关反馈</span></div>'
    + '<button data-toggle="sfx" class="'+(SET.sfx?'on':'')+'">'+(SET.sfx?'已开启':'已关闭')+'</button></div>'
    + '<div class="setRow"><div class="setLabel"><b>界面字号</b><span>机库/商店/设置面板同步缩放</span></div>'
    + '<select id="setScale">'
    + [['0.9','紧凑 90%'],['1','标准 100%'],['1.12','较大 112%'],['1.24','特大 124%'],['1.3','超大 130%']].map(function(o){
        return '<option value="'+o[0]+'" '+(Math.abs(SET.uiScale-parseFloat(o[0]))<0.01?'selected':'')+'>'+o[1]+'</option>';
      }).join('') + '</select></div>'
    + '<div class="setRow"><div class="setLabel"><b>按键映射</b><span>点击右侧键位后，按下新键；Esc 取消</span></div></div>'
    + '<div class="keyGrid">';
  for(var i=0;i<BIND_DEFS.length;i++){
    var a=BIND_DEFS[i][0], nm=BIND_DEFS[i][1];
    h += '<div class="keyRow"><span>'+nm+'</span><button data-bind="'+a+'" class="'+(captureBind===a?'capturing':'')+'">'
      + (captureBind===a?'按下新键…':bindLabel(SET.binds[a])) + '</button></div>';
  }
  h += '</div><div class="hint" style="font-size:11px;color:#6e99b2;text-align:left;margin-top:2px">提示：方向键、W/↑、鼠标左键仍保留为默认备用操作。</div>';
  host.innerHTML = h;
  var ts = host.querySelectorAll('[data-toggle]');
  for(var t=0;t<ts.length;t++){
    ts[t].addEventListener('click', function(){
      var k=this.getAttribute('data-toggle');
      SET[k]=!SET[k]; saveSettings(); applySettings(); renderSettings();
    });
  }
  var bs = host.querySelectorAll('[data-bind]');
  for(var b=0;b<bs.length;b++){
    bs[b].addEventListener('click', function(){
      captureBind=this.getAttribute('data-bind'); renderSettings();
    });
  }
  var sel=document.getElementById('setScale');
  if(sel) sel.addEventListener('change', function(){ SET.uiScale=parseFloat(this.value)||1; saveSettings(); applySettings(); });
}
function captureBinding(code){
  if(code === 'Escape'){ captureBind=null; renderSettings(); return; }
  var action=captureBind, old=SET.binds[action], dup=null;
  for(var k in SET.binds){ if(k!==action && SET.binds[k]===code) dup=k; }
  SET.binds[action]=code;
  if(dup) SET.binds[dup]=old;
  captureBind=null; saveSettings(); renderSettings();
}
function openSettings(from){
  settingsFrom = from || 'title';
  if(settingsFrom === 'title') state='title'; else state='paused';
  activePanel='settings'; renderSettings(); showScreen('settings');
}
function closeSettings(){
  activePanel=null;
  if(settingsFrom === 'title'){ state='title'; showScreen('title'); }
  else { state='paused'; renderPause(); showScreen('pause'); }
}

/* 输入法激活时 e.code 可能缺失，退回 e.key 映射，避免“键盘不动” */
function codeFromEvent(e){
  if(e.code && e.code !== 'Unidentified') return e.code;
  var k = e.key || '';
  if(k === ' ') return 'Space';
  if(k.length === 1){
    if(/[a-z]/i.test(k)) return 'Key' + k.toUpperCase();
    if(/[0-9]/.test(k)) return 'Digit' + k;
  }
  var alias = {Shift:'ShiftLeft', Control:'ControlLeft', Alt:'AltLeft'};
  return alias[k] || k;
}
window.addEventListener('keydown', function(e){
  var raw = codeFromEvent(e);
  if(captureBind){ e.preventDefault(); captureBinding(raw); return; }
  var c = canonicalKey(raw);
  if(PREVENT[c] || raw !== c) e.preventDefault();
  keys[c] = true;
  if(e.repeat) return;
  var gv = document.getElementById('gViewer');
  if(gv && gv.classList.contains('on')){
    if(c === 'ArrowLeft'){ stepGallery(-1); return; }
    if(c === 'ArrowRight'){ stepGallery(1); return; }
    if(c === 'Escape'){ closeGalleryViewer(); return; }
    if(c === 'Enter'){ setGalleryLive(!galleryLive); return; }
  }


  var _tutO = document.getElementById('tutOverlay');
  if(_tutO && _tutO.classList.contains('on')){
    if(c === 'Escape'){ e.preventDefault(); closeTutorial(); return; }
    if(c === 'Enter' || c === 'Space' || c === 'KeyJ' || c === 'KeyF'){ e.preventDefault(); tutNext(); return; }
    return;
  }
  if(c === 'Enter'){
    if(state==='title'){ if(!tutSeen()) openTutorial(true); else startRun(0); }
    else if(state==='over') retryLevel(true);
    else if(state==='clear') nextLevel();
    return;
  }
  if(c === 'KeyR'){
    if(state==='playing' || state==='paused' || state==='over') retryLevel(state==='over');
    return;
  }
  if(c === 'KeyP' || c === 'Escape'){
    if(activePanel === 'settings'){ closeSettings(); return; }
    if(activePanel){ closePanel(); }
    else togglePause();
    return;
  }
  if(c === 'KeyG'){
    if(activePanel === 'gallery'){ closePanel(); return; }
    if(state === 'title'){ openPanel('gallery','title'); return; }
    if(state === 'paused' && !activePanel){ openPanel('gallery','pause'); return; }
  }
  if(c === 'KeyM'){
    SET.music = SET.sfx = !(SET.music || SET.sfx);
    saveSettings(); applySettings(); toast(SET.music?'声音：开':'声音：关');
    return;
  }
  if(state !== 'playing') return;

  if(c === 'Space' || c === 'KeyW' || c === 'ArrowUp'){ jumpBuffer = 8; jumpHeld = true; }
  if(c === 'Digit1' || c === 'Digit2' || c === 'Digit3' || c === 'Digit4' || c === 'Digit5' ||
     c === 'Digit6' || c === 'Digit7' || c === 'Digit8' || c === 'Digit9'){ setWeaponSlot(+c.slice(5)-1); }
  if(c === 'Digit0') setWeaponSlot(9);
  if(c === 'KeyQ') cycleWeapon(-1);
  if(c === 'KeyE') cycleWeapon(1);
  if(c === 'KeyF'){ if(nearShop()) openPanel('shop','game'); else if(nearBench()) openPanel('fusion','game'); else tryQuickEquip(); }
});
window.addEventListener('keyup', function(e){
  var c = canonicalKey(e.code);
  keys[c] = false;
  if(c==='Space' || c==='KeyW' || c==='ArrowUp') jumpHeld = false;
});
/* 中文输入法开始组字时清空按键，避免角色卡住一直走 */
document.addEventListener('compositionstart', function(){
  for(var k in keys){ keys[k] = false; }
  jumpHeld = false;
});
canvas.addEventListener('mousemove', function(e){
  var r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX-r.left)/r.width*W;
  mouse.y = (e.clientY-r.top)/r.height*H;
  mouse.active = true;
});
canvas.addEventListener('mousedown', function(e){
  if(e.button===0){ mouse.down = true; SFX.resume(); }
  else if(e.button===2){ e.preventDefault(); SFX.resume(); tryDash(); }
});
window.addEventListener('mouseup', function(e){ if(e.button===0) mouse.down = false; });
canvas.addEventListener('contextmenu', function(e){ e.preventDefault(); });
window.addEventListener('blur', function(){
  if(state==='playing'){ state='paused'; renderPause(); showScreen('pause'); }
});

var TOUCH = {on:false, firing:false, playOn:false, aimX:0, aimY:0, aimMag:0, aimActive:false};
function goFullscreen(){
  try{
    var el = document.documentElement;
    if(!document.fullscreenElement && el.requestFullscreen){
      var p = el.requestFullscreen({navigationUI:'hide'});
      if(p && p.catch) p.catch(function(){});
    }
    if(screen.orientation && screen.orientation.lock){
      var q = screen.orientation.lock('landscape');
      if(q && q.catch) q.catch(function(){});
    }
  }catch(e){}
}
/* ---------- 触屏操作（仅触屏设备启用，桌面完全不受影响） ---------- */
(function initTouch(){
  var hasTouch = ('ontouchstart' in window) ||
    (typeof navigator !== 'undefined' && (navigator.maxTouchPoints||0) > 0);
  TOUCH.on = hasTouch;
  PERF.lowFx = hasTouch;
  PERF.maxParticles = hasTouch ? 220 : 800;
  PERF.maxEffects = hasTouch ? 36 : 60;
  PERF.maxTexts = hasTouch ? 24 : 40;
  // 触屏设备显示虚拟摇杆；桌面端只绑定不显示，不影响键鼠
  if(hasTouch && document.body && document.body.classList) document.body.classList.add('touch');
  var zone = document.getElementById('stickZone'), knob = document.getElementById('stickKnob');
  if(!zone || !knob) return;
  zone.setAttribute('data-touch-wired', 'v13');

  var active = false, pid = null;
  function apply(dx, dy){
    var r = zone.getBoundingClientRect();
    var max = Math.max(28, r.width*0.30);
    var len = Math.sqrt(dx*dx + dy*dy);
    if(len > max){ dx = dx/len*max; dy = dy/len*max; }
    knob.style.transform = 'translate(' + Math.round(dx) + 'px,' + Math.round(dy) + 'px)';
    var nx = dx/max, ny = dy/max;
    TOUCH.aimX = nx; TOUCH.aimY = ny;
    TOUCH.aimMag = Math.min(1, Math.sqrt(nx*nx + ny*ny));
    TOUCH.aimActive = TOUCH.aimMag > 0.28;
    keys.KeyA = nx < -0.3;
    keys.KeyD = nx > 0.3;
    if(ny > 0.55) keys.KeyS = true;
    else if(!keys.__downHold) keys.KeyS = false;
  }
  function stickDown(e){
    if(active) return;
    active = true; pid = e.pointerId;
    try{ if(zone.setPointerCapture) zone.setPointerCapture(pid); }catch(err){}
    zone.classList.add('active');
    var r = zone.getBoundingClientRect();
    apply(e.clientX-(r.left+r.width/2), e.clientY-(r.top+r.height/2));
    e.preventDefault();
  }
  function stickMove(e){
    if(!active || e.pointerId !== pid) return;
    var r = zone.getBoundingClientRect();
    apply(e.clientX-(r.left+r.width/2), e.clientY-(r.top+r.height/2));
    e.preventDefault();
  }
  function stickUp(e){
    if(e && e.pointerId !== pid) return;
    active = false; pid = null;
    zone.classList.remove('active');
    TOUCH.aimX = 0; TOUCH.aimY = 0; TOUCH.aimMag = 0; TOUCH.aimActive = false;
    keys.KeyA = keys.KeyD = false;
    if(!keys.__downHold) keys.KeyS = false;
    knob.style.transform = 'translate(0,0)';
  }
  zone.addEventListener('pointerdown', stickDown);
  zone.addEventListener('pointermove', stickMove);
  zone.addEventListener('pointerup', stickUp);
  zone.addEventListener('pointercancel', stickUp);

  function haptic(ms){ try{ if(navigator.vibrate) navigator.vibrate(ms); }catch(err){} }
  function bindHold(id, onDown, onUp){
    var b = document.getElementById(id);
    if(!b) return;
    var activeId = null;
    function down(e){
      if(activeId !== null) return;
      activeId = e.pointerId;
      try{ if(b.setPointerCapture) b.setPointerCapture(e.pointerId); }catch(err){}
      b.classList.add('pressed');
      haptic(8);
      onDown(); e.preventDefault();
    }
    function up(e){
      if(activeId === null) return;
      if(e && e.pointerId !== undefined && e.pointerId !== activeId) return;
      activeId = null;
      b.classList.remove('pressed');
      onUp();
      if(e && e.preventDefault) e.preventDefault();
    }
    b.addEventListener('pointerdown', down);
    b.addEventListener('pointerup', up);
    b.addEventListener('pointercancel', up);
    b.addEventListener('lostpointercapture', up);
  }
  bindHold('tJump', function(){ jumpBuffer = 8; jumpHeld = true; }, function(){ jumpHeld = false; });
  bindHold('tFire', function(){ TOUCH.firing = true; mouse.down = true; SFX.resume(); },
    function(){ TOUCH.firing = false; mouse.down = false; });
  bindHold('tSwap', function(){ cycleWeapon(1); }, function(){});
  bindHold('tDash', function(){ tryDash(); }, function(){});
  for(var si=0; si<4; si++){
    (function(k){
      bindHold('tS' + k, function(){ keys[SKILL_KEYS[k]] = true; },
        function(){ keys[SKILL_KEYS[k]] = false; });
    })(si);
  }
  var ub = document.getElementById('tUse');
  if(ub){
    ub.addEventListener('pointerdown', function(e){
      e.preventDefault();
      if(state !== 'playing') return;
      ub.classList.add('pressed');
      haptic(10);
      if(quickGear) tryQuickEquip();
      else if(nearShop()) openPanel('shop','game');
      else if(nearBench()) openPanel('fusion','game');
    });
    ub.addEventListener('pointerup', function(){ ub.classList.remove('pressed'); });
    ub.addEventListener('pointercancel', function(){ ub.classList.remove('pressed'); });
  }
  var pb = document.getElementById('tPause');
  if(pb) pb.addEventListener('click', function(e){
    e.preventDefault();
    if(activePanel) closePanel(); else togglePause();
  });

  // 触屏设备：首次触摸即请求全屏 + 横屏（浏览器要求用户手势，无法纯自动）
  if(hasTouch){
    var fsOnce = function(){
      goFullscreen();
      document.removeEventListener('pointerdown', fsOnce, true);
    };
    document.addEventListener('pointerdown', fsOnce, true);
  }
  document.addEventListener('contextmenu', function(e){
    var t = e.target;
    if(t && t.closest && t.closest('#touchUI')) e.preventDefault();
  });

  var sb = document.getElementById('startBtn');
  if(sb) sb.addEventListener('click', goFullscreen);
})();

/* ============================================================
   3. 音效
   ============================================================ */
var SFX = (function(){
  var ac=null, master=null, noiseBuf=null, muted=false;
  function ensure(){
    if(ac) return ac;
    var AC = window.AudioContext||window.webkitAudioContext;
    if(!AC) return null;
    ac = new AC();
    master = ac.createGain(); master.gain.value = 0.4; master.connect(ac.destination);
    var len = Math.floor(ac.sampleRate*0.4);
    noiseBuf = ac.createBuffer(1,len,ac.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for(var i=0;i<len;i++) d[i] = Math.random()*2-1;
    return ac;
  }
  function tone(f0,f1,dur,type,vol){
    if(muted) return;
    var a=ensure(); if(!a) return;
    var o=a.createOscillator(), g=a.createGain(), t0=a.currentTime;
    o.type=type||'square';
    o.frequency.setValueAtTime(Math.max(20,f0),t0);
    o.frequency.exponentialRampToValueAtTime(Math.max(20,f1),t0+dur);
    g.gain.setValueAtTime(Math.max(0.0001,vol||0.1),t0);
    g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    o.connect(g); g.connect(master); o.start(t0); o.stop(t0+dur+0.03);
  }
  function noise(dur,vol,freq){
    if(muted) return;
    var a=ensure(); if(!a) return;
    var s=a.createBufferSource(); s.buffer=noiseBuf;
    var f=a.createBiquadFilter(); f.type='lowpass'; f.frequency.value=freq||900;
    var g=a.createGain(), t0=a.currentTime;
    g.gain.setValueAtTime(Math.max(0.0001,vol||0.2),t0);
    g.gain.exponentialRampToValueAtTime(0.0001,t0+dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t0); s.stop(t0+dur);
  }
  return {
    resume:function(){ var a=ensure(); if(a&&a.state==='suspended') a.resume(); },
    toggle:function(){ muted=!muted; return muted; },
    setMuted:function(v){ muted=!!v; },
    shoot:function(){ tone(760,430,0.055,'square',0.045); },
    scatter:function(){ noise(0.1,0.08,2400); tone(320,150,0.08,'square',0.04); },
    rail:function(){ tone(200,60,0.18,'sawtooth',0.08); noise(0.12,0.07,700); },
    mg:function(){ tone(980,600,0.035,'square',0.03); },
    flame:function(){ noise(0.16,0.05,1400); },
    missile:function(){ tone(300,700,0.12,'sawtooth',0.045); },
    grenade:function(){ tone(220,90,0.1,'triangle',0.06); },
    beam:function(){ tone(1200,300,0.16,'sawtooth',0.06); },
    saw:function(){ tone(420,520,0.12,'square',0.04); },
    chain:function(){ tone(1400,700,0.1,'square',0.05); },
    mine:function(){ tone(700,900,0.05,'square',0.04); },
    jump:function(){ tone(360,650,0.09,'sine',0.04); },
    dbl:function(){ tone(520,940,0.09,'triangle',0.04); },
    jet:function(){ noise(0.06,0.016,1800); },
    dash:function(){ noise(0.12,0.05,1400); tone(520,180,0.12,'sawtooth',0.05); },
    shieldHit:function(){ tone(760,260,0.16,'triangle',0.06); noise(0.1,0.04,900); },
    skillDrop:function(){ noise(0.4,0.06,2200); tone(220,880,0.18,'triangle',0.05);
      setTimeout(function(){ tone(880,1760,0.22,'triangle',0.05); },120);
      setTimeout(function(){ tone(1760,2400,0.3,'sine',0.04); },260); },
    drop:function(){ tone(300,180,0.08,'triangle',0.04); },
    hurt:function(){ tone(250,70,0.24,'sawtooth',0.11); },
    hit:function(){ tone(980,320,0.04,'square',0.03); },
    boom:function(){ noise(0.32,0.22,520); tone(130,40,0.26,'sawtooth',0.08); },
    pick:function(){ tone(880,1340,0.08,'sine',0.055); },
    equip:function(){ tone(600,900,0.1,'triangle',0.06); },
    forge:function(){ tone(180,520,0.35,'sawtooth',0.08); noise(0.3,0.1,900); setTimeout(function(){ tone(700,1200,0.2,'triangle',0.06); },260); },
    empty:function(){ tone(150,110,0.06,'square',0.04); },
    boss:function(){ tone(95,48,0.5,'sawtooth',0.1); noise(0.5,0.09,300); },
    levelUp:function(){ [660,880,1100].forEach(function(f,i){ setTimeout(function(){ tone(f,f,0.16,'triangle',0.06); }, i*90); }); },
    win:function(){ [523,659,784,1046].forEach(function(f,i){ setTimeout(function(){ tone(f,f,0.22,'triangle',0.08); }, i*130); }); },
    lose:function(){ [420,330,250,150].forEach(function(f,i){ setTimeout(function(){ tone(f,f*0.88,0.28,'sawtooth',0.08); }, i*145); }); }
  };
})();

/* ============================================================
   4. 背景音乐（程序化）
   ============================================================ */
var BGM = (function(){
  var ac=null, master=null, comp=null, delayNode=null, fb=null, wet=null, noiseBuf=null;
  var timer=null, step=0, next=0, playing=false, curTheme='foundry', muted=false, intensity=0, comboLevel=0;
  var MODES = {
    minor:[0,2,3,5,7,8,10], major:[0,2,4,5,7,9,11], dorian:[0,2,3,5,7,9,10],
    phrygian:[0,1,3,5,7,8,10], lydian:[0,2,4,6,7,9,11], locrian:[0,1,3,5,6,8,10]
  };
  var SONGS = {
    foundry:{bpm:102, root:45, mode:'minor',    prog:[0,5,2,6], drums:'industrial', lead:[4,2,4,5,2,0,2,-1]},
    cool:   {bpm:94,  root:41, mode:'dorian',   prog:[0,3,6,4], drums:'ambient',    lead:[2,4,2,0,-1,2,4,2]},
    teal:   {bpm:110, root:48, mode:'major',    prog:[0,4,5,3], drums:'industrial', lead:[4,5,4,2,0,2,4,5]},
    scrap:  {bpm:114, root:40, mode:'phrygian', prog:[0,1,0,6], drums:'industrial', lead:[0,1,4,1,0,-1,1,0]},
    boss1:  {bpm:144, root:38, mode:'phrygian', prog:[0,1,5,4], drums:'boss',        lead:[0,1,4,5,4,1,0,1]},
    slag:   {bpm:106, root:43, mode:'phrygian', prog:[0,6,5,1], drums:'industrial', lead:[4,3,1,0,1,3,4,5]},
    reactor:{bpm:118, root:36, mode:'minor',    prog:[0,5,3,6], drums:'pulse',       lead:[2,0,4,2,5,4,2,0]},
    dark:   {bpm:88,  root:37, mode:'locrian',  prog:[0,1,4,6], drums:'ambient',     lead:[0,-1,1,0,3,1,0,-1]},
    steel:  {bpm:112, root:44, mode:'major',    prog:[0,3,4,5], drums:'industrial',  lead:[4,2,5,4,2,0,4,2]},
    core:   {bpm:138, root:34, mode:'phrygian', prog:[0,1,5,1], drums:'boss',        lead:[0,4,5,4,1,0,1,5]},
    hive:   {bpm:126, root:39, mode:'dorian',   prog:[0,4,2,6], drums:'tribal',      lead:[2,4,5,4,2,0,-1,2]}
  };
  var DRUMS = {
    industrial:{kick:[1,0,0,0,1,0,0,1,0,0,1,0,1,0,1,0], snare:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,1], hat:[0,0,1,0,0,0,1,0,0,0,1,0,0,1,1,1], clank:true},
    boss:{kick:[1,0,0,1,0,0,1,0,1,0,0,1,0,0,1,0], snare:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,1,0], hat:[1,0,1,0,1,0,1,0,1,0,1,0,1,1,1,1], clank:true},
    pulse:{kick:[1,0,0,0,0,0,0,0,1,0,0,0,0,0,1,0], snare:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0], hat:[0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1], clank:false},
    ambient:{kick:[1,0,0,0,0,0,0,0,0,0,1,0,0,0,0,0], snare:[], hat:[0,0,0,1,0,0,0,0,0,0,0,1,0,0,0,0], clank:false},
    tribal:{kick:[1,0,0,0,0,1,0,0,1,0,0,0,0,1,0,0], snare:[0,0,1,0,0,0,0,1,0,0,1,0,0,0,1,0], hat:[0,0,0,0,1,0,0,0,0,0,0,0,1,0,0,0], clank:false}
  };
  function ensure(){
    if(ac) return ac;
    var AC = window.AudioContext||window.webkitAudioContext;
    if(!AC) return null;
    ac = new AC();
    comp = ac.createDynamicsCompressor();
    comp.threshold.value = -20; comp.knee.value = 24; comp.ratio.value = 3.2;
    comp.attack.value = 0.004; comp.release.value = 0.22;
    master = ac.createGain(); master.gain.value = muted?0:0.34;
    master.connect(comp); comp.connect(ac.destination);
    delayNode = ac.createDelay(0.6); delayNode.delayTime.value = 0.26;
    fb = ac.createGain(); fb.gain.value = 0.2;
    wet = ac.createGain(); wet.gain.value = 0.17;
    delayNode.connect(fb); fb.connect(delayNode); delayNode.connect(wet); wet.connect(master);
    var len = Math.floor(ac.sampleRate*0.5);
    noiseBuf = ac.createBuffer(1,len,ac.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for(var i=0;i<len;i++) d[i] = Math.random()*2-1;
    return ac;
  }
  function degSemi(mode, d){
    var n = 7, i = ((d%n)+n)%n, o = Math.floor(d/n);
    return mode[i] + o*12;
  }
  function env(g,t,vol,atk,dur){
    g.gain.setValueAtTime(0.0001,t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002,vol),t+atk);
    g.gain.exponentialRampToValueAtTime(0.0001,t+dur);
  }
  function kick(t){
    if(muted||!ac) return;
    var o=ac.createOscillator(), g=ac.createGain();
    o.type='sine'; o.frequency.setValueAtTime(148,t);
    o.frequency.exponentialRampToValueAtTime(44,t+0.13);
    env(g,t,0.52,0.004,0.2);
    o.connect(g); g.connect(master); o.start(t); o.stop(t+0.22);
  }
  function snare(t){
    if(muted||!ac) return;
    var s=ac.createBufferSource(); s.buffer=noiseBuf;
    var f=ac.createBiquadFilter(); f.type='bandpass'; f.frequency.value=1900; f.Q.value=0.8;
    var g=ac.createGain(); env(g,t,0.2,0.003,0.13);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t+0.15);
    var o=ac.createOscillator(), og=ac.createGain();
    o.type='triangle'; o.frequency.setValueAtTime(196,t); o.frequency.exponentialRampToValueAtTime(120,t+0.09);
    env(og,t,0.11,0.003,0.1); o.connect(og); og.connect(master); o.start(t); o.stop(t+0.12);
  }
  function hat(t,vol){
    if(muted||!ac) return;
    var s=ac.createBufferSource(); s.buffer=noiseBuf;
    var f=ac.createBiquadFilter(); f.type='highpass'; f.frequency.value=7200;
    var g=ac.createGain(); env(g,t,vol,0.002,0.045);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t+0.06);
  }
  function clank(t){
    if(muted||!ac) return;
    var s=ac.createBufferSource(); s.buffer=noiseBuf;
    var f=ac.createBiquadFilter(); f.type='bandpass'; f.frequency.value=3200; f.Q.value=4;
    var g=ac.createGain(); env(g,t,0.09,0.002,0.09);
    s.connect(f); f.connect(g); g.connect(master); s.start(t); s.stop(t+0.1);
  }
  function bass(t,f,dur){
    if(muted||!ac) return;
    var o=ac.createOscillator(), o2=ac.createOscillator(), g=ac.createGain();
    o.type='triangle'; o.frequency.value=f;
    o2.type='sine'; o2.frequency.value=f/2;
    env(g,t,0.13,0.012,dur);
    o.connect(g); o2.connect(g); g.connect(master); o.start(t); o2.start(t);
    o.stop(t+dur+0.02); o2.stop(t+dur+0.02);
  }
  function pad(t,freqs,dur){
    if(muted||!ac) return;
    var g=ac.createGain(), f=ac.createBiquadFilter();
    f.type='lowpass'; f.frequency.value=780; f.Q.value=0.6;
    g.gain.setValueAtTime(0.0001,t);
    g.gain.linearRampToValueAtTime(0.052,t+0.45);
    g.gain.linearRampToValueAtTime(0.0001,t+dur);
    f.connect(g); g.connect(master);
    for(var i=0;i<freqs.length;i++){
      for(var k=0;k<2;k++){
        var o=ac.createOscillator();
        o.type='sawtooth'; o.frequency.value=freqs[i];
        o.detune.value = k? 6 : -6;
        o.connect(f); o.start(t); o.stop(t+dur+0.05);
      }
    }
  }
  function arp(t,f,dur){
    if(muted||!ac) return;
    var o=ac.createOscillator(), g=ac.createGain();
    o.type='triangle'; o.frequency.value=f;
    env(g,t,0.042,0.004,dur);
    o.connect(g); g.connect(master); g.connect(delayNode); o.start(t); o.stop(t+dur+0.02);
  }
  function lead(t,f,dur){
    if(muted||!ac) return;
    var o=ac.createOscillator(), o2=ac.createOscillator(), g=ac.createGain(), lp=ac.createBiquadFilter();
    o.type='sawtooth'; o.frequency.value=f; o.detune.value=-7;
    o2.type='square'; o2.frequency.value=f; o2.detune.value=7;
    lp.type='lowpass'; lp.frequency.value=1900;
    env(g,t,0.045,0.02,dur);
    o.connect(lp); o2.connect(lp); lp.connect(g); g.connect(master); g.connect(delayNode);
    o.start(t); o2.start(t); o.stop(t+dur+0.03); o2.stop(t+dur+0.03);
  }
  function playStep(s,t){
    var song = SONGS[curTheme] || SONGS.foundry;
    var mode = MODES[song.mode] || MODES.minor;
    var bar = Math.floor(s/16)%4, pos = s%16;
    var spb = 60/song.bpm/4;
    var root = song.root + degSemi(mode, song.prog[bar]);
    var d = DRUMS[song.drums] || DRUMS.industrial;
    if(d.kick[pos]) kick(t);
    if(d.snare[pos]) snare(t);
    if(d.hat[pos]) hat(t, pos%4===0?0.055:0.03);
    if(comboLevel >= 1 && pos%4 === 2) hat(t, 0.026);
    if(comboLevel >= 2 && pos%2 === 1) hat(t, 0.016);
    if(comboLevel >= 2 && pos === 11) clank(t);
    if(intensity && (pos===7 || pos===15)) snare(t);
    if(d.clank && pos===14 && bar===3) clank(t);
    if(pos===0 || pos===3 || pos===6 || pos===8 || pos===11 || pos===14){
      var bd = pos===8 ? 2 : (pos===14 ? 4 : 0);
      bass(t, midiFreq(root + degSemi(mode, bd) - 12), spb*1.5);
    }
    if(pos===0){
      pad(t, [0,2,4].map(function(x){ return midiFreq(root + degSemi(mode,x) + 12); }), spb*15.2);
    }
    if(pos%2===0){
      var seq=[0,1,2,1,2,0,1,2], ai=seq[((pos/2)|0)%8], ci=[0,2,4][ai%3];
      arp(t, midiFreq(root + degSemi(mode, ci) + 24 + (intensity && pos%8===0?12:0)), spb*1.1);
    }
    if((bar===1 || bar===2 || (bar===3 && intensity===0)) && pos%2===0){
      var li = (pos/2)|0, off = song.lead[li];
      if(off !== undefined && off > -1) lead(t, midiFreq(root + degSemi(mode, off) + 24), spb*2.1);
    }
  }
  function schedule(){
    if(!playing||!ac) return;
    var song = SONGS[curTheme] || SONGS.foundry;
    var spb = 60/song.bpm/4;
    while(next < ac.currentTime+0.24){ playStep(step,next); next += spb; step++; }
  }
  return {
    play: function(theme){
      var th = SONGS[theme] ? theme : 'foundry';
      var a = ensure(); if(!a) return;
      if(a.state === 'suspended' && a.resume) a.resume();
      if(playing && th === curTheme) return;
      curTheme = th; playing = true; step = 0; intensity = 0; comboLevel = 0;
      next = a.currentTime + 0.06;
      if(timer) clearInterval(timer);
      timer = setInterval(schedule, 60);
    },
    stop: function(){
      playing = false;
      if(timer){ clearInterval(timer); timer = null; }
    },
    setIntensity: function(v){ intensity = v?1:0; },
    setCombo: function(n){ comboLevel = n>=20?2:(n>=10?1:0); },
    setMuted: function(m){ muted = m; if(master) master.gain.value = m?0:0.34; }
  };
})();

/* ============================================================
   5. 武器（20 基础 + 融合）
   ============================================================ */
var WEAPON_BASES = [
  {name:'脉冲枪', short:'脉冲', base:'bolt', color:'#6ff4ff', cd:10, cost:0, dmg:1, speed:12, r:4, pellets:1, pierce:1, mods:[], dropLevel:0},
  {name:'散射器', short:'散射', base:'bolt', color:'#ffd166', cd:24, cost:4, dmg:1, speed:9.4, r:3.6, pellets:5, pierce:1, mods:[], dropLevel:0},
  {name:'电磁炮', short:'电磁', base:'bolt', color:'#c09bff', cd:34, cost:9, dmg:4, speed:17, r:6, pellets:1, pierce:3, mods:[], dropLevel:0},
  {name:'速射机炮', short:'机炮', base:'bolt', color:'#9dff8b', cd:6, cost:1, dmg:1, speed:13, r:3, pellets:1, pierce:1, mods:[], dropLevel:1},
  {name:'双管霰炮', short:'霰炮', base:'bolt', color:'#ffb36b', cd:40, cost:6, dmg:1.5, speed:9, r:3.4, pellets:8, pierce:1, mods:[], dropLevel:5},
  {name:'火焰喷射', short:'火焰', base:'flame', color:'#ff8a3d', cd:4, cost:0.8, dmg:0.65, speed:7.6, r:10, pellets:1, pierce:99, mods:['burn'], dropLevel:2},
  {name:'追踪导弹', short:'导弹', base:'missile', color:'#ff6f9c', cd:28, cost:5, dmg:6, speed:6, r:5, pellets:1, pierce:1, mods:['homing','explosive'], dropLevel:3},
  {name:'等离子榴弹', short:'榴弹', base:'grenade', color:'#7cffb0', cd:36, cost:7, dmg:9, speed:8, r:6, pellets:1, pierce:1, mods:['explosive'], dropLevel:4},
  {name:'激光束', short:'激光', base:'beam', color:'#8be9ff', cd:26, cost:6, dmg:3, speed:0, r:4, pellets:1, pierce:99, mods:[], dropLevel:6},
  {name:'回旋锯片', short:'回旋', base:'saw', color:'#ffe066', cd:30, cost:5, dmg:2, speed:11, r:7, pellets:1, pierce:99, mods:[], dropLevel:7},
  {name:'闪电链', short:'闪电', base:'chain', color:'#b38bff', cd:30, cost:8, dmg:3, speed:0, r:6, pellets:1, pierce:99, mods:['chain'], dropLevel:8},
  {name:'地雷布置器', short:'地雷', base:'mine', color:'#ffd166', cd:26, cost:4, dmg:10, speed:0, r:8, pellets:1, pierce:1, mods:['mine'], dropLevel:9},
  {name:'重型磁轨', short:'磁轨', base:'bolt', color:'#ff9de0', cd:55, cost:14, dmg:9, speed:20, r:7, pellets:1, pierce:6, mods:[], dropLevel:10},
  {name:'钉刺钉枪', short:'钉枪', base:'bolt', shape:'nail', color:'#a8ff6f', cd:12, cost:2, dmg:1.4, speed:15, r:3.4, pellets:1, pierce:3, mods:[], dropLevel:11},
  {name:'熔渣喷枪', short:'熔渣', base:'flame', shape:'slag', color:'#ffb066', cd:5, cost:1.1, dmg:0.85, speed:7.4, r:11, pellets:1, pierce:99, mods:['burn'], dropLevel:12},
  {name:'蜂群导弹', short:'蜂群', base:'missile', shape:'swarm', color:'#ff8fb8', cd:34, cost:8, dmg:4.2, speed:6.4, r:4.2, pellets:3, pierce:1, mods:['homing','explosive'], dropLevel:13},
  {name:'重力榴弹', short:'重力', base:'grenade', shape:'gravity', color:'#a0ffd0', cd:44, cost:10, dmg:12, speed:7.6, r:7.5, pellets:1, pierce:1, mods:['explosive','vamp'], dropLevel:14},
  {name:'灼蚀光束', short:'灼蚀', base:'beam', color:'#9df0ff', cd:32, cost:9, dmg:4.6, speed:0, r:4, pellets:1, pierce:99, mods:['burn'], dropLevel:16},
  {name:'子母雷', short:'子母', base:'mine', color:'#ffe066', cd:30, cost:6, dmg:8, speed:0, r:9, pellets:1, pierce:1, mods:['mine','explosive'], dropLevel:17},
  {name:'湮灭磁轨', short:'湮灭', base:'bolt', shape:'rail', color:'#ffd6ff', cd:64, cost:16, dmg:15, speed:22, r:8, pellets:1, pierce:9, mods:['vamp'], dropLevel:18}
];
var MOD_INFO = {
  explosive:{n:'爆裂', d:'命中产生范围爆炸'},
  homing:{n:'追踪', d:'弹体自动追踪敌人'},
  mine:{n:'布雷', d:'命中点留下地雷'},
  chain:{n:'链电', d:'命中后向邻近敌人放电'},
  vamp:{n:'噬能', d:'击破目标回复能量'},
  burn:{n:'灼烧', d:'命中附加持续伤害'}
};
var FUSE_EXTRA = ['explosive','homing','mine','chain','vamp','burn'];
var FUSE_MUTATION = ['heavy','rapid','spread','pierce'];

/* ---------- 融合重制：结果阶梯 / 武器原型 / 科幻命名 ---------- */
var FUSE_TIERS = [
  {id:'catastrophe', label:'崩解', prefix:'崩解·', w:5,  dmg:0.60, cd:1.35, cost:1.28, color:'#ff5c5c', kind:'bad'},
  {id:'bad',         label:'畸变', prefix:'畸变·', w:15, dmg:0.74, cd:1.20, cost:1.10, color:'#c9a0ff', kind:'bad'},
  {id:'normal',      label:'稳定', prefix:'',      w:44, dmg:1.00, cd:1.00, cost:1.00, color:null,      kind:'ok'},
  {id:'good',        label:'精工', prefix:'精工·', w:27, dmg:1.20, cd:0.91, cost:0.93, color:'#ffd166', kind:'gold'},
  {id:'legendary',   label:'神铸', prefix:'神铸·', w:9,  dmg:1.50, cd:0.82, cost:0.85, color:'#ff8a3d', kind:'legend'}
];
var TIER_BY_ID = {};
FUSE_TIERS.forEach(function(t){ TIER_BY_ID[t.id] = t; });

/* 科幻词库：按原型取核心词 + 后缀，避免把基础武器名拼接 */
var NAME_POOLS = {
  rail:  {cores:['裂空','贯穿','破晓','穿星','折光'],   titles:['者','之刃','长枪','锋']},
  storm: {cores:['雷暴','电弧','雷霆','链域','涌流'],   titles:['之链','风暴','之环','回响']},
  burst: {cores:['熵爆','裂变','湮灭','星陨','熔核'],   titles:['炮','之怒','核心','洪流']},
  swarm: {cores:['蜂群','群星','潮涌','织群'],           titles:['之巢','母舰','之群','炮']},
  leech: {cores:['噬星','汲能','深渊','引力','黑洞'],   titles:['之牙','核心','者','之噬']},
  inferno:{cores:['熔流','炎狱','灼蚀','赤潮','烬火'],  titles:['之息','洪流','之焰','之炉']},
  prism: {cores:['棱镜','光栅','折跃','折射','相位'],   titles:['矩阵','之眼','棱','之镜']},
  mine:  {cores:['织网','雷区','蛛网','陷阱'],           titles:['之环','场','炮','之域']},
  twin:  {cores:['双子','镜影','成双','叠影'],           titles:['之翼','者','炮','之双']},
  void:  {cores:['虚空','终焉','奇点','无相','熵'],     titles:['之眼','回响','序曲','之门']},
  nova:  {cores:['超新','星核','黎明','天穹','白洞'],   titles:['之耀','爆发','核心','之辉']},
  saw:   {cores:['幻锯','裂解','齿轮','涡刃'],           titles:['之环','之牙','者','回响']},
  flak:  {cores:['破片','碎星','霰云','裂霰'],           titles:['炮','之雨','之群','核心']}
};
var GEN_EPITHET = ['','· 共振','· 觉醒','· 超载','· 终式','· 超维','· 终焉','· 起源','· ∞'];
var EVO_PREFIX = ['觉醒','超载','终焉','起源','超维','奇点'];
var EVO_EPITHET = ['· 终式','· 完全体','· 超维','· 终焉','· 起源'];
var NAME_ADJ = ['相位','量子','熵能','等离子','反物质','超导','星核','虚空','磁暴','折跃','棱镜','熔火','霜核','电弧','引力','共鸣','黑曜','赤潮','极光','奇点','暗物质','超新'];

/* 融合原型：决定射击形态、词条倾向、属性倾向与命名词库 */
var FUSION_ARCHETYPES = [
  {id:'rail',   label:'裂空', base:'bolt',    shape:'rail',    color:'#9df0ff', dmgMul:1.10, cdMul:1.02, costMul:1.00, speedMul:1.28, rMul:1.0,  pierce:3, pellets:0, addMods:[],                    pool:'rail'},
  {id:'leech',  label:'噬星', base:'bolt',    shape:'bolt',    color:'#ffd6ff', dmgMul:1.12, cdMul:1.00, costMul:0.96, speedMul:1.05, rMul:1.0,  pierce:1, pellets:0, addMods:['vamp'],              pool:'leech'},
  {id:'twin',   label:'双子', base:'bolt',    shape:'bolt',    color:'#9dff8b', dmgMul:0.88, cdMul:0.88, costMul:1.00, speedMul:1.0,  rMul:1.0,  pierce:0, pellets:3, addMods:[],                    pool:'twin'},
  {id:'nova',   label:'星核', base:'bolt',    shape:'rail',    color:'#ffd6ff', dmgMul:1.26, cdMul:1.02, costMul:1.06, speedMul:1.10, rMul:1.0,  pierce:2, pellets:0, addMods:['explosive'],         pool:'nova'},
  {id:'flak',   label:'破片', base:'bolt',    shape:'bolt',    color:'#ffb36b', dmgMul:0.90, cdMul:1.06, costMul:1.00, speedMul:0.95, rMul:1.0,  pierce:0, pellets:4, addMods:['explosive'],         pool:'flak'},
  {id:'inferno',label:'熔流', base:'flame',   shape:'slag',    color:'#ff8a3d', dmgMul:1.05, cdMul:0.98, costMul:0.90, speedMul:1.0,  rMul:1.30, pierce:0, pellets:0, addMods:['burn'],              pool:'inferno'},
  {id:'swarm',  label:'蜂群', base:'missile', shape:'swarm',   color:'#ff8fb8', dmgMul:0.95, cdMul:1.00, costMul:1.00, speedMul:1.0,  rMul:1.0,  pierce:0, pellets:2, addMods:['homing'],            pool:'swarm'},
  {id:'burst',  label:'熵爆', base:'grenade', shape:'grenade', color:'#7cffb0', dmgMul:1.22, cdMul:1.05, costMul:1.02, speedMul:1.0,  rMul:1.20, pierce:0, pellets:1, addMods:['explosive'],         pool:'burst'},
  {id:'void',   label:'虚空', base:'grenade', shape:'gravity', color:'#a0ffd0', dmgMul:1.30, cdMul:1.08, costMul:1.04, speedMul:1.0,  rMul:1.10, pierce:0, pellets:0, addMods:['explosive','vamp'],  pool:'void'},
  {id:'prism',  label:'棱镜', base:'beam',    shape:'beam',    color:'#8be9ff', dmgMul:1.15, cdMul:0.92, costMul:0.95, speedMul:1.0,  rMul:1.0,  pierce:2, pellets:0, addMods:[],                    pool:'prism'},
  {id:'saw',    label:'涡刃', base:'saw',     shape:'saw',     color:'#fff0a0', dmgMul:1.08, cdMul:0.90, costMul:1.00, speedMul:1.10, rMul:1.0,  pierce:2, pellets:1, addMods:[],                    pool:'saw'},
  {id:'storm',  label:'雷暴', base:'chain',   shape:'chain',   color:'#b38bff', dmgMul:1.00, cdMul:0.86, costMul:0.95, speedMul:1.0,  rMul:1.0,  pierce:1, pellets:0, addMods:['chain'],             pool:'storm'},
  {id:'mine',   label:'织网', base:'mine',    shape:'mine',    color:'#ffd166', dmgMul:1.10, cdMul:0.96, costMul:0.95, speedMul:1.0,  rMul:1.15, pierce:0, pellets:0, addMods:['mine','explosive'],  pool:'mine'}
];
var ARCH_BY_ID = {};
FUSION_ARCHETYPES.forEach(function(a){ ARCH_BY_ID[a.id] = a; });

function pickFuseTier(rng){
  var tot = 0; FUSE_TIERS.forEach(function(t){ tot += t.w; });
  var r = rng()*tot;
  for(var i=0;i<FUSE_TIERS.length;i++){ r -= FUSE_TIERS[i].w; if(r <= 0) return FUSE_TIERS[i]; }
  return FUSE_TIERS[FUSE_TIERS.length-1];
}
function archOf(w){
  if(w && w.archetype && ARCH_BY_ID[w.archetype]) return ARCH_BY_ID[w.archetype];
  var base = w ? w.base : 'bolt';
  for(var i=0;i<FUSION_ARCHETYPES.length;i++) if(FUSION_ARCHETYPES[i].base === base) return FUSION_ARCHETYPES[i];
  return FUSION_ARCHETYPES[0];
}
function pickArchetype(a, b, rng){
  var bases = [a.base, b.base];
  var cands = FUSION_ARCHETYPES.filter(function(x){ return bases.indexOf(x.base) >= 0; });
  if(!cands.length) cands = FUSION_ARCHETYPES.slice();
  var wts = cands.map(function(x){
    var wt = 1;
    if(x.id === a.archetype || x.id === b.archetype) wt += 2.5;
    return wt;
  });
  var tot = 0; wts.forEach(function(w){ tot += w; });
  var r = rng()*tot;
  for(var i=0;i<cands.length;i++){ r -= wts[i]; if(r <= 0) return cands[i]; }
  return cands[cands.length-1];
}
function makeRng(seed){ var st = (seed>>>0)||1; return function(){ st = (Math.imul(st,1664525) + 1013904223) >>> 0; return st/4294967296; }; }
function genWeaponName(arch, tier, fusCount, seed, phase){
  var pool = NAME_POOLS[arch.pool] || NAME_POOLS.nova;
  var r = makeRng(seed);
  var core = pool.cores[Math.floor(r()*pool.cores.length)];
  var title = pool.titles[Math.floor(r()*pool.titles.length)];
  var adj = NAME_ADJ[Math.floor(r()*NAME_ADJ.length)];
  var name;
  if(phase === 'evo'){
    name = EVO_PREFIX[Math.floor(r()*EVO_PREFIX.length)] + '·' + adj + core + title;
    name += EVO_EPITHET[Math.min(Math.max(0,(fusCount||2)-2), EVO_EPITHET.length-1)];
  } else {
    name = (tier && tier.prefix ? tier.prefix : '') + adj + core + title;
    if((fusCount||0) >= 2) name += GEN_EPITHET[Math.min(fusCount-1, GEN_EPITHET.length-1)];
  }
  return {name:name, core:core};
}
function evoInfo(w){
  var arch = archOf(w);
  var seed = (((w && w.nameSeed) ? w.nameSeed : 0x1234abcd) ^ 0x5bd1e995) >>> 0;
  var g = genWeaponName(arch, {prefix:'觉醒·'}, (w && w.fusCount ? w.fusCount : 2) + 1, seed, 'evo');
  return {n:g.name, core:g.core, color:arch.color, arch:arch};
}
function tierNote(tid){
  if(tid === 'catastrophe') return '▲ 共鸣崩解 · 两把武器已消耗，退回一把被削弱的原体';
  if(tid === 'bad') return '▲ 共鸣畸变 · 数值被压缩，冷却与耗能上升';
  if(tid === 'legendary') return '★ 神铸 · 传说级强化，额外获得一条词条';
  if(tid === 'good') return '★ 精工 · 伤害与冷却双优化';
  return '● 共鸣稳定 · 属性小幅浮动';
}
function candidateArchetypeLabels(a, b){
  var bases = [a.base, b.base], seen = {}, out = [];
  FUSION_ARCHETYPES.forEach(function(x){ if(bases.indexOf(x.base) >= 0 && !seen[x.id]){ seen[x.id] = 1; out.push(x.label); } });
  if(!out.length) out.push('未知');
  return out.slice(0, 6).join(' / ');
}

var weaponUid = 0;
function makeWeapon(defIdx){
  var d = WEAPON_BASES[defIdx];
  return {uid:++weaponUid, bid:defIdx, name:d.name, short:d.short, color:d.color, base:d.base, shape:d.shape||d.base,
    fusCount:0, evolved:false, evoTries:0, perfect:false,
    cd:d.cd, cost:d.cost, dmg:d.dmg, speed:d.speed, r:d.r, pellets:d.pellets, pierce:d.pierce,
    mods:d.mods.slice(), lvl:0, fused:false};
}
function fuseWeapons(a, b){
  var rng = Math.random;
  var tier = pickFuseTier(rng);
  var arch = pickArchetype(a, b, rng);
  if(tier.id === 'catastrophe'){
    var src = rng() < 0.5 ? a : b;
    var rev = JSON.parse(JSON.stringify(src));
    rev.uid = ++weaponUid;
    rev.dmg = Math.max(0.6, Math.round(rev.dmg*0.7*10)/10);
    rev.cd = Math.round(rev.cd*1.2*10)/10;
    rev.cost = Math.round((rev.cost||0)*1.12*10)/10;
    rev.fusCount = 0; rev.evolved = false; rev.evoTries = 0; rev.perfect = false;
    rev.archetype = archOf(src).id;
    rev.tier = 'catastrophe';
    var seed = (Math.random()*1e9)|0;
    var gc = genWeaponName(archOf(src), tier, 1, seed, 'fusion');
    rev.name = gc.name; rev.short = gc.core;
    rev.unstable = true; rev.reverted = true; rev.premium = false; rev.mutation = null;
    rev.nameSeed = seed;
    return rev;
  }
  var dmg = (a.dmg + b.dmg)*0.55 * arch.dmgMul * tier.dmg * rand(0.92,1.22);
  var cd = Math.max(5, (a.cd + b.cd)*0.5 * arch.cdMul * tier.cd * rand(0.9,1.1));
  var cost = Math.max(0, (a.cost + b.cost)*0.5 * arch.costMul * tier.cost * rand(0.92,1.1));
  var speed = Math.max(a.speed||9, b.speed||9) * (arch.speedMul||1) * rand(0.95,1.08);
  var r = Math.max(a.r, b.r) * (arch.rMul||1);
  var pellets = Math.max(a.pellets||1, b.pellets||1) + (arch.pellets||0);
  var pierce = Math.max(a.pierce||1, b.pierce||1) + (arch.pierce||0);
  var mods = [];
  a.mods.concat(b.mods).forEach(function(m){ if(mods.indexOf(m) < 0) mods.push(m); });
  (arch.addMods||[]).forEach(function(m){ if(mods.indexOf(m) < 0) mods.push(m); });
  if(tier.id === 'legendary'){
    var pool = FUSE_EXTRA.filter(function(m){ return mods.indexOf(m) < 0; });
    if(pool.length && mods.length < 4) mods.push(pool[Math.floor(rng()*pool.length)]);
  }
  if(mods.length > 4) mods = mods.slice(0,4);
  var fusCount = Math.max(a.fusCount||0, b.fusCount||0) + 1;
  var seed2 = (Math.random()*1e9)|0;
  var g = genWeaponName(arch, tier, fusCount, seed2, 'fusion');
  return {
    uid:++weaponUid, bid:-1, name:g.name, short:g.core,
    color: tier.color || arch.color, base:arch.base, shape:arch.shape,
    cd:Math.round(cd*10)/10, cost:Math.round(cost*10)/10, dmg:Math.round(dmg*10)/10,
    speed:Math.round(speed*10)/10, r:Math.round(r*10)/10, pellets:pellets, pierce:pierce,
    mods:mods, lvl:Math.max(a.lvl,b.lvl)+1, fused:true, mutation:null,
    archetype:arch.id, tier:tier.id, nameSeed:seed2,
    fusCount:fusCount, evolved:false, evoTries:0, perfect:false,
    unstable: tier.id==='bad', premium: (tier.id==='good'||tier.id==='legendary'), reverted:false
  };
}
function weaponDps(w){ return (w.dmg*(w.pellets||1))/(w.cd/60); }

/* ============================================================
   6. 装备
   ============================================================ */
var GEAR_SLOTS = [
  {key:'hat', name:'头盔'}, {key:'gloves', name:'手套'}, {key:'top', name:'上衣'},
  {key:'pants', name:'下衣'}, {key:'boots', name:'靴子'}
];
var GEAR_STATS = [
  {key:'hp', name:'机体上限', suffix:''},
  {key:'dmg', name:'武器伤害', suffix:'%'},
  {key:'spd', name:'移动速度', suffix:'%'},
  {key:'rate', name:'射速', suffix:'%'},
  {key:'eng', name:'能量回复', suffix:'%'},
  {key:'jump', name:'跳跃力', suffix:'%'}
];
var RARITY = [
  {n:'普通', cls:'rar1', mul:1.0},
  {n:'精良', cls:'rar2', mul:1.45},
  {n:'稀有', cls:'rar3', mul:1.95},
  {n:'史诗', cls:'rar4', mul:2.6},
  {n:'传说', cls:'rar5', mul:3.5}
];
var GEAR_PREFIX = ['废铁','标准','强化','精密','过载','军用','实验型','重装'];
var GEAR_SUFFIX = ['原型','I','II','III','MK-2','原型机','改'];
var GEAR_SETS = {
  thermal:{n:'散热套', c:'#8be9ff'},
  siege:{n:'重装套', c:'#ffb36b'},
  scout:{n:'侦察套', c:'#9dff8b'}
};
function setTier(key){
  var n = 0;
  GEAR_SLOTS.forEach(function(s){ var g = run.gear[s.key]; if(g && g.set === key) n++; });
  return n >= 5 ? 5 : n >= 4 ? 4 : n >= 2 ? 2 : 0;
}
function setSummary(){
  var parts = [];
  for(var k in GEAR_SETS){
    var n = 0;
    GEAR_SLOTS.forEach(function(s){ var g = run.gear[s.key]; if(g && g.set === k) n++; });
    if(n > 0) parts.push(GEAR_SETS[k].n + ' ' + n + '/5');
  }
  return parts.join(' · ');
}

function gearStatText(g){
  return GEAR_STATS.filter(function(s){ return g.stats[s.key]; }).map(function(s){
    var v = g.stats[s.key];
    if(s.key === 'hp') return '+' + v + ' 上限';
    return '+' + Math.round(v*100) + '% ' + s.name;
  }).join(' · ');
}
function makeGear(level, forceRarity){
  var slot = GEAR_SLOTS[Math.floor(Math.random()*GEAR_SLOTS.length)];
  var r = Math.random();
  var ri = forceRarity !== undefined ? forceRarity : (r < 0.48 ? 0 : r < 0.78 ? 1 : r < 0.93 ? 2 : r < 0.985 ? 3 : 4);
  var mult = RARITY[ri].mul;
  var stats = {};
  var n = 1 + Math.floor(Math.random()*2);
  var pool = GEAR_STATS.slice();
  for(var i=0;i<n;i++){
    var s = pool.splice(Math.floor(Math.random()*pool.length),1)[0];
    if(s.key === 'hp') stats.hp = Math.round((6 + level*1.6)*mult*rand(0.85,1.2));
    else stats[s.key] = Math.round((0.03 + level*0.004)*mult*rand(0.85,1.25)*1000)/1000;
  }
  var name = GEAR_PREFIX[Math.floor(Math.random()*GEAR_PREFIX.length)] + slot.name;
  if(ri >= 2) name += '·' + GEAR_SUFFIX[Math.floor(Math.random()*GEAR_SUFFIX.length)];
  if(ri === 4) name = '传说·' + name;
  var setKey = null;
  if(Math.random() < 0.45){
    var setKeys = Object.keys(GEAR_SETS);
    setKey = setKeys[Math.floor(Math.random()*setKeys.length)];
  }
  return {uid:++gearUid, slot:slot.key, name:name, rarity:ri, stats:stats, set:setKey};
}
var gearUid = 0;

/* ============================================================
   7. 关卡定义（20 关）
   ============================================================ */
var LEVEL_DEFS = [
  {n:'熔炉入口', s:'FOUNDRY ENTRY', theme:'foundry', type:'run', width:2800, diff:1},
  {n:'冷却管道', s:'COOLANT DUCTS', theme:'cool', type:'run', width:2900, diff:1},
  {n:'装配车间', s:'ASSEMBLY HALL', theme:'teal', type:'run', width:3000, diff:2},
  {n:'废料压榨区', s:'SCRAP CRUSHER', theme:'scrap', type:'run', width:3100, diff:2},
  {n:'破碎车间', s:'TITAN-PRESS', theme:'boss1', type:'boss', width:1440, diff:3, boss:'press'},
  {n:'熔渣走廊', s:'SLAG CORRIDOR', theme:'slag', type:'run', width:3200, diff:3},
  {n:'反应堆外环', s:'REACTOR RING', theme:'reactor', type:'run', width:3300, diff:3},
  {n:'无人值守区', s:'UNMANNED ZONE', theme:'dark', type:'run', width:3400, diff:4},
  {n:'核心输送带', s:'CORE CONVEYOR', theme:'steel', type:'run', width:3500, diff:4},
  {n:'熔炉核心', s:'FORGE-CORE', theme:'core', type:'boss', width:1600, diff:5, boss:'core'},
  {n:'蒸汽回廊', s:'STEAM GALLERY', theme:'cool', type:'run', width:3400, diff:5},
  {n:'铆钉工坊', s:'RIVET WORKS', theme:'teal', type:'run', width:3500, diff:5},
  {n:'废铁迷宫', s:'IRON MAZE', theme:'scrap', type:'run', width:3600, diff:6},
  {n:'高压电站', s:'HIGH VOLTAGE', theme:'reactor', type:'run', width:3700, diff:6},
  {n:'蜂巢车间', s:'THE HIVE', theme:'hive', type:'boss', width:1500, diff:7, boss:'hive'},
  {n:'焦油隧道', s:'TAR TUNNEL', theme:'slag', type:'run', width:3600, diff:7},
  {n:'液压车间', s:'HYDRAULIC BAY', theme:'steel', type:'run', width:3700, diff:7},
  {n:'黑暗熔道', s:'DARK FURNACE', theme:'dark', type:'run', width:3800, diff:8},
  {n:'终末装甲区', s:'FINAL ARMOR', theme:'foundry', type:'run', width:3900, diff:8},
  {n:'熔炉王座', s:'THE WARDEN', theme:'core', type:'boss', width:1700, diff:9, boss:'warden'}
];

var THEMES = {
  foundry:{sky:['#0b1420','#1c2b3d','#0a1018'], far:'#12202f', mid:'#16293a', near:'rgba(14,28,44,0.92)', glow:'50,160,220'},
  cool:{sky:['#050e1a','#0d2033','#06101c'], far:'#0d1d2b', mid:'#123049', near:'rgba(10,26,42,0.92)', glow:'80,200,255'},
  teal:{sky:['#04140f','#0b2a26','#06120f'], far:'#0e2420', mid:'#10322d', near:'rgba(8,30,26,0.92)', glow:'80,255,190'},
  scrap:{sky:['#171208','#2a2210','#120e06'], far:'#241d0e', mid:'#2e2612', near:'rgba(30,24,12,0.92)', glow:'255,180,80'},
  boss1:{sky:['#1a0808','#331010','#100505'], far:'#2a1010', mid:'#3a1414', near:'rgba(40,14,14,0.92)', glow:'255,90,80'},
  slag:{sky:['#1a0f06','#331d0c','#120a04'], far:'#2a180a', mid:'#3a2210', near:'rgba(38,22,10,0.92)', glow:'255,140,60'},
  reactor:{sky:['#100a1c','#231a3a','#0c0814'], far:'#1a1430', mid:'#241c44', near:'rgba(24,18,44,0.92)', glow:'150,110,255'},
  dark:{sky:['#05090f','#0d1620','#04070b'], far:'#0b1520', mid:'#10202c', near:'rgba(8,16,24,0.94)', glow:'70,180,200'},
  steel:{sky:['#081219','#102736','#050e14'], far:'#0e1f2b', mid:'#143040', near:'rgba(10,26,36,0.92)', glow:'120,200,230'},
  core:{sky:['#1c0f04','#3a1e08','#120801'], far:'#2c1606', mid:'#3e220a', near:'rgba(42,24,8,0.92)', glow:'255,200,90'},
  hive:{sky:['#06140a','#0f2a16','#04100a'], far:'#0c2214', mid:'#12301c', near:'rgba(10,28,16,0.92)', glow:'120,255,140'}
};

/* ============================================================
   8. 运行状态 / 成长
   ============================================================ */
var run = {
  levelIndex:0, hp:100, energy:100, score:0, runScore:0, runTime:0,
  weapons:[], weaponIdx:0,
  gear:{hat:null,gloves:null,top:null,pants:null,boots:null},
  inventory:[], scrap:0,
  skills:{jetpack:false, shield:false},
  skillSlots:[null,null,null,null],
  lvl:1, xp:0, points:0,
  attr:{hp:0,dmg:0,spd:0,rate:0,eng:0,jump:0}
};
var SKILL_DEFS = {
  jetpack:{id:'jetpack', name:'喷气背包', color:'#7dfaff', key:'ShiftLeft',
    desc:'空中按住技能键喷气飞行，持续消耗能量'},
  shield:{id:'shield', name:'护盾', color:'#8fb4ff', key:'KeyZ',
    desc:'按技能键开/关护盾，受击按伤害耗能，闲置缓慢耗能'}
};
var SKILL_KEYS = ['KeyZ','KeyX','KeyC','ShiftLeft'];
var SKILL_KEY_LABELS = ['Z','X','C','Shift'];
var SKILL_TOUCH_LABELS = ['Z','X','C','⇧'];
function skillSlotOf(id){
  if(!run || !run.skillSlots) return -1;
  return run.skillSlots.indexOf(id);
}
function equipSkill(id){
  if(!run || !hasSkill(id)) return false;
  if(!run.skillSlots) run.skillSlots = [null,null,null,null];
  while(run.skillSlots.length < 4) run.skillSlots.push(null);
  if(run.skillSlots.indexOf(id) >= 0) return true;
  var prefer = id === 'jetpack' ? 3 : -1;
  if(prefer >= 0 && !run.skillSlots[prefer]){
    run.skillSlots[prefer] = id;
    return true;
  }
  var free = run.skillSlots.indexOf(null);
  if(free < 0) return false;
  run.skillSlots[free] = id;
  return true;
}
var skillFx = null;
var skillSel = null;
var levelPillarT = 0, levelPillarX = 0, levelPillarBase = 0, levelPillarW = 30;
function triggerLevelPillar(){
  if(!player) return;
  levelPillarT = 72;
  levelPillarX = player.x + player.w/2;
  levelPillarBase = player.y + player.h;
  levelPillarW = 30;
  for(var i=0;i<26;i++){
    particles.push({x:levelPillarX+rand(-16,16), y:levelPillarBase-rand(0,20), vx:rand(-0.8,0.8), vy:rand(-6.5,-2.5),
      life:rand(30,64), max:64, s:rand(1.6,3.4), color:i%2?'#ffffff':'#dff6ff', kind:'spark'});
  }
  shake = Math.max(shake, 6);
  flashScreen = Math.max(flashScreen, 10);
}
function hasSkill(id){ return !!(run && run.skills && run.skills[id]); }
function grantSkill(id, source){
  if(!run || hasSkill(id) || !SKILL_DEFS[id]) return false;
  run.skills = run.skills || {};
  run.skills[id] = true;
  if(player) player[id] = true;
  equipSkill(id);
  if(source && source !== 'shop'){
    skillFx = {t:150, max:150, id:id, source:source};
    shake = Math.max(shake, 18);
    flashScreen = Math.max(flashScreen, 36);
    for(var i=0;i<70;i++){
      particles.push({x:W/2+rand(-90,90), y:H/2+rand(-50,50), vx:rand(-6,6), vy:rand(-7,2),
        life:rand(30,90), max:90, s:rand(2,5.5), color:i%3===0?'#fff6c0':'#7dfaff', kind:'spark'});
    }
    paSay(source === 'boss' ? 'PA：Boss 核心回收 —— ' + SKILL_DEFS[id].name + ' 已装载。' : 'PA：稀有模块信号 —— 检测到' + SKILL_DEFS[id].name + '。');
    SFX.skillDrop();
    var sIdx = skillSlotOf(id);
    toast((source === 'boss' ? 'Boss 掉落：' : '稀有掉落：') + SKILL_DEFS[id].name +
      (sIdx >= 0 ? (' · 已装入技能槽 ' + SKILL_KEY_LABELS[sIdx]) : ' · 技能槽已满，去机库配置'));
  } else {
    SFX.equip();
  }
  return true;
}
var ATTR_DEFS = [
  {key:'hp', name:'机体上限', per:'每点 +10 上限'},
  {key:'dmg', name:'武器伤害', per:'每点 +6%'},
  {key:'spd', name:'移动速度', per:'每点 +2%'},
  {key:'rate', name:'射速', per:'每点 +4%'},
  {key:'eng', name:'能量回复', per:'每点 +8%'},
  {key:'jump', name:'跳跃力', per:'每点 +2%'}
];
function gearSum(key){
  var sum = 0;
  for(var k in run.gear){
    if(!Object.prototype.hasOwnProperty.call(run.gear,k)) continue;
    var g = run.gear[k];
    if(g && g.stats && g.stats[key]) sum += g.stats[key];
  }
  return sum;
}
function maxHp(){ return Math.round(100 + run.attr.hp*10 + gearSum('hp') + (setTier('siege') >= 2 ? 20 : 0)); }
var PART_KINDS = {
  shield:{n:'护盾线圈', c:'#7fd8ff', soft:'rgba(127,216,255,0.24)', d:'受伤 -50%'},
  cannon:{n:'过载炮管', c:'#ffb347', soft:'rgba(255,179,71,0.24)', d:'伤害 +40%'},
  thruster:{n:'推进器叶片', c:'#8bffb0', soft:'rgba(139,255,176,0.24)', d:'移速 +25%'}
};
function dmgMul(){ return 1 + run.attr.dmg*0.06 + gearSum('dmg') + (setTier('thermal') >= 5 ? 0.2 : 0) + (setTier('siege') >= 5 ? 0.15 : 0) + (player && player.part && player.part.kind === 'cannon' ? 0.4 : 0); }
function spdMul(){ return 1 + run.attr.spd*0.02 + gearSum('spd') + (setTier('scout') >= 2 ? 0.08 : 0) + (player && player.part && player.part.kind === 'thruster' ? 0.25 : 0); }
function rateMul(){ return 1 + run.attr.rate*0.04 + gearSum('rate') + (setTier('scout') >= 5 ? 0.10 : 0); }
function engMul(){ return 1 + run.attr.eng*0.08 + gearSum('eng') + (setTier('thermal') >= 2 ? 0.15 : 0); }
function jumpMul(){ return 1 + run.attr.jump*0.02 + gearSum('jump') + (setTier('scout') >= 4 ? 0.08 : 0); }
function xpNext(){ return Math.round(80 + run.lvl*60 + Math.pow(run.lvl,1.7)*8); }
function addXp(n){
  run.xp += n;
  while(run.xp >= xpNext()){
    run.xp -= xpNext();
    run.lvl++;
    run.points += 2;
    toast('等级提升！Lv.' + run.lvl + ' · 属性点 +2');
    SFX.levelUp();
    triggerLevelPillar();
  }
}
function spendPoint(key){
  if(run.points <= 0) return;
  if(!ATTR_DEFS.some(function(a){ return a.key===key; })) return;
  run.points--;
  run.attr[key]++;
  if(key === 'hp' && player) player.hp = Math.min(maxHp(), player.hp + 10);
  SFX.equip();
}

/* ============================================================
   9. 全局状态
   ============================================================ */
var state = 'title';
var activePanel = null, panelFrom = 'pause';
var levelIndex = 0, level = null, levelW = 3000;
var player=null, solids=[], platforms=[], pits=[], hazards=[], enemies=[], items=[], benches=[], shop=null;
var traps=[], paText='', paT=0;
var pbullets=[], ebullets=[], particles=[], mines=[], effects=[], pendingBeams=[], boss=null;
var dmgTexts=[], hurtFxT=0, hurtFxDir=1;
var cam = {x:0};
var tick=0, elapsed=0, shake=0, deathT=0, winT=0, flashScreen=0, hitstop=0;
var bossGateT = 0;
var score=0, kills=0, energyCollected=0, levelDamage=0, combo=0, comboT=0, maxCombo=0;
var toastText='', toastT=0, uidSeq=0, quickGear=null, quickGearT=0;

var screens = {title:'titleScreen',pause:'pauseScreen',clear:'clearScreen',over:'overScreen',
  victory:'victoryScreen',char:'charScreen',fusion:'fusionScreen',save:'saveScreen',shop:'shopScreen',stats:'statsScreen',settings:'settingsScreen',gallery:'galleryScreen'};
function showScreen(name){
  for(var k in screens){
    if(!Object.prototype.hasOwnProperty.call(screens,k)) continue;
    document.getElementById(screens[k]).classList.toggle('show', k===name);
  }
}
function toast(t){ toastText = t; toastT = 110; }

/* ---------- 进度存档 ---------- */
var save = {unlocked:1, best:{}};
function loadSave(){
  try{
    var raw = localStorage.getItem('steelPulseSaveV3');
    if(raw){
      var s = JSON.parse(raw);
      if(s && typeof s.unlocked === 'number'){ save.unlocked = clamp(s.unlocked|0,1,20); save.best = s.best||{}; }
    }
  }catch(e){}
}
function writeSave(){
  try{ localStorage.setItem('steelPulseSaveV3', JSON.stringify(save)); }catch(e){}
}
loadSave();

/* ---------- 难度 / 账号统计 / 每日挑战 ---------- */
var DIFF_KEY = 'steelPulseDiffV1', PROFILE_KEY = 'steelPulseProfileV1', DAILY_KEY = 'steelPulseDailyV1';
var DIFFS = {
  casual:{key:'casual', n:'休闲', hp:0.8, dmg:0.7, scrap:1.25, c:'#7dffb0'},
  normal:{key:'normal', n:'标准', hp:1.0, dmg:1.0, scrap:1.0, c:'#8fe6ff'},
  hard:{key:'hard', n:'硬核', hp:1.35, dmg:1.4, scrap:0.9, c:'#ff9166'}
};
var diffKey = 'normal';
function D(){ return DIFFS[diffKey] || DIFFS.normal; }
function loadDiff(){
  try{ var k = localStorage.getItem(DIFF_KEY); if(DIFFS[k]) diffKey = k; }catch(e){}
}
function writeDiff(){
  try{ localStorage.setItem(DIFF_KEY, diffKey); }catch(e){}
}
var profile = {runs:0, clears:0, hardClears:0, kills:0, deaths:0, bestTime:0,
  fusions:0, maxCombo:0, scrapTotal:0, dailyDone:0, endlessBest:0, bossKills:0,
  eliteKills:0, noHitClears:0, perfectEvolves:0, weaponKills:{}, ach:{}};
function loadProfile(){
  try{
    var raw = localStorage.getItem(PROFILE_KEY);
    if(raw){
      var o = JSON.parse(raw);
      if(o && typeof o === 'object'){
        for(var k in profile){
          if(Object.prototype.hasOwnProperty.call(o, k)) profile[k] = o[k];
        }
        profile.weaponKills = o.weaponKills || {};
        profile.ach = o.ach || {};
      }
    }
  }catch(e){}
}
function writeProfile(){
  try{ localStorage.setItem(PROFILE_KEY, JSON.stringify(profile)); }catch(e){}
}
var dailyBest = null;
function loadDaily(){
  try{
    var raw = localStorage.getItem(DAILY_KEY);
    if(raw){ var o = JSON.parse(raw); if(o && o.date) dailyBest = o; }
  }catch(e){}
}
function writeDaily(){
  try{ localStorage.setItem(DAILY_KEY, JSON.stringify(dailyBest)); }catch(e){}
}
var ACHS = [
  {id:'first', n:'初次击破', d:'累计击破 1 个敌人', c:function(p){ return p.kills >= 1; }},
  {id:'hundred', n:'百人斩', d:'累计击破 100 个敌人', c:function(p){ return p.kills >= 100; }},
  {id:'thousand', n:'流水线清道夫', d:'累计击破 1000 个敌人', c:function(p){ return p.kills >= 1000; }},
  {id:'escape', n:'逃出工厂', d:'通关一次主线', c:function(p){ return p.clears >= 1; }},
  {id:'hardcore', n:'硬核突围', d:'在硬核难度通关', c:function(p){ return p.hardClears >= 1; }},
  {id:'alchemist', n:'炼金术士', d:'累计融合 10 次武器', c:function(p){ return p.fusions >= 10; }},
  {id:'fusion30', n:'融合狂人', d:'累计融合 30 次武器', c:function(p){ return p.fusions >= 30; }},
  {id:'combo', n:'连击大师', d:'单局打出 20 连击', c:function(p){ return p.maxCombo >= 20; }},
  {id:'combo30', n:'停不下来', d:'单局打出 30 连击', c:function(p){ return p.maxCombo >= 30; }},
  {id:'scrap', n:'废料大亨', d:'累计获得 1000 废料', c:function(p){ return p.scrapTotal >= 1000; }},
  {id:'rich', n:'废料资本家', d:'累计获得 5000 废料', c:function(p){ return p.scrapTotal >= 5000; }},
  {id:'boss4', n:'Boss 猎手', d:'击败 4 个 Boss', c:function(p){ return (p.bossKills||0) >= 4; }},
  {id:'elite10', n:'精英克星', d:'击败 10 只精英怪', c:function(p){ return (p.eliteKills||0) >= 10; }},
  {id:'noHit', n:'零伤通关', d:'无伤通过任意一关', c:function(p){ return (p.noHitClears||0) >= 1; }},
  {id:'perfect', n:'完美共鸣', d:'完成一次完美进化', c:function(p){ return (p.perfectEvolves||0) >= 1; }},
  {id:'veteran', n:'老兵不死', d:'累计出击 10 次', c:function(p){ return p.runs >= 10; }}
];
var achPopup = null, achQueue = [];
function showAch(a){
  if(!a) return;
  if(achPopup) achQueue.push(a);
  else achPopup = {n:a.n, d:a.d, t:190};
}
function checkAchievements(){
  var got = false;
  ACHS.forEach(function(a){
    if(profile.ach[a.id]) return;
    if(a.c(profile)){
      profile.ach[a.id] = 1;
      got = true;
      showAch(a);
      SFX.equip();
      toast('成就解锁 · ' + a.n);
    }
  });
  if(got) writeProfile();
}
function todayKey(){
  var d = new Date();
  var m = String(d.getMonth()+1), day = String(d.getDate());
  if(m.length < 2) m = '0' + m;
  if(day.length < 2) day = '0' + day;
  return d.getFullYear() + '-' + m + '-' + day;
}
function addScrap(n){
  var g = Math.max(0, Math.round(n * D().scrap));
  run.scrap += g;
  profile.scrapTotal += g;
  checkAchievements();
  return g;
}
function setDiff(k, silent){
  if(!DIFFS[k]) return;
  diffKey = k;
  writeDiff();
  syncDiffUI();
  if(!silent) toast('难度 · ' + D().n);
}
function syncDiffUI(){
  var els = document.querySelectorAll ? document.querySelectorAll('#diffRow .diff') : [];
  for(var i=0;i<els.length;i++){
    var on = els[i].getAttribute('data-d') === diffKey;
    els[i].classList.toggle('on', on);
  }
  var hint = document.getElementById('diffHint');
  if(hint){
    hint.textContent = '难度 · ' + D().n + '：敌人血量 ×' + D().hp + ' · 伤害 ×' + D().dmg +
      ' · 废料 ×' + D().scrap + '（标题页可切换）';
  }
}
loadDiff(); loadProfile(); loadDaily();

/* ============================================================
   10. 关卡生成
   ============================================================ */
function genRunLevel(def){
  var dailySalt = (run && run.daily) ? (parseInt(String(run.daily).replace(/-/g,''),10) % 100000) : 0;
  var rng = mulberry32(9377 + levelIndex*131 + dailySalt);
  var width = def.width;
  solids = []; pits = []; platforms = []; hazards = []; enemies = []; items = []; benches = []; traps = [];

  var segs = [], cursor = 0;
  while(true){
    var len = 470 + Math.round(rng()*380);
    var end = Math.min(width, cursor+len);
    segs.push([cursor, end]);
    if(end >= width) break;
    var nextX = end + 70 + Math.round(rng()*45);
    if(nextX >= width-220){
      segs[segs.length-1][1] = width;
      break;
    }
    cursor = nextX;
  }
  for(var i=0;i<segs.length;i++){
    var g = segs[i];
    solids.push({x:g[0], y:GY, w:g[1]-g[0], h:H-GY, leftPit:i>0, rightPit:i<segs.length-1});
    if(i < segs.length-1) pits.push({x:g[1], w:segs[i+1][0]-g[1]});
  }

  var diff = def.diff;
  segs.forEach(function(sg){
    var sw = sg[1]-sg[0];
    if(sw < 250) return;
    var count = 1 + (rng() > 0.55 ? 1 : 0);
    for(var k=0;k<count;k++){
      var pw = 110 + Math.round(rng()*70);
      if(sw - pw - 120 <= 0) continue;
      var px = sg[0] + 60 + Math.round(rng()*(sw - pw - 120));
      var py = 246 + Math.round(rng()*4)*34;
      platforms.push({x:px, y:py, w:pw, h:16});
    }
  });

  segs.forEach(function(sg, si){
    var sw = sg[1]-sg[0];
    if(sw < 320) return;
    var x0 = sg[0] + 130, x1 = sg[1] - 190;
    if(x1 <= x0) return;
    if(rng() < 0.75){
      var sx = Math.round(x0 + rng()*(x1-x0));
      hazards.push({kind:'spike', x:sx, y:GY-16, w:60 + Math.round(rng()*40), h:16});
    }
    if(diff >= 3 && rng() < 0.42){
      var cx = Math.round(x0 + rng()*(x1-x0));
      hazards.push({kind:'crusher', x:cx, y:330, top:330, travel:100, dir:1, speed:1.15, w:56, h:46});
    }
    if(diff >= 4 && rng() < 0.36){
      var lx = Math.round(x0 + rng()*(x1-x0));
      hazards.push({kind:'laser', x:lx, y:168, w:14, h:GY-168, t:(si*67)%200, on:false, warn:false});
    }
  });

  // v2.0 场景处决机关：燃料桶 / 蒸汽阀 / 吊装夹具
  var trapKinds = ['barrel','valve','cable'];
  var trapN = diff >= 5 ? 3 : 2;
  for(var ti=0; ti<trapN; ti++){
    var sgT = segs[Math.min(segs.length-1, 1 + Math.floor(ti * Math.max(1,segs.length-2) / Math.max(1,trapN-1)))];
    if(!sgT) continue;
    var tx = Math.round(sgT[0] + (sgT[1]-sgT[0]) * (0.34 + ti*0.16));
    tx = clamp(tx, sgT[0]+70, sgT[1]-70);
    traps.push({kind:trapKinds[ti%3], x:tx, y:GY, w:36, h:50, hp:3, maxHp:3, dead:false, t:ti*53, armed:0, phase:0});
  }

  var pool = [['sentry',1],['drone',1],['turret',1]];
  if(diff >= 3) pool.push(['bomber',1],['shield',1]);
  if(diff >= 5) pool.push(['gunship',1],['sniper',1]);
  if(diff >= 7) pool.push(['spitter',1],['orbiter',1]);

  solids.forEach(function(s){
    var sw = s.w;
    if(sw < 280) return;
    var n = 1 + Math.floor(rng()*Math.min(3, 1 + diff/3));
    for(var k=0;k<n;k++){
      var t = pool[Math.floor(rng()*pool.length)][0];
      var ex = s.x + 80 + rng()*(sw-160);
      var e = makeEnemy(t, Math.round(ex), 240 + Math.round(rng()*70));
      if(e) enemies.push(e);
    }
  });

  // 空中单位
  var airCount = 1 + Math.round(diff*0.5);
  for(var a=0;a<airCount;a++){
    var t2 = diff >= 7 && rng() < 0.4 ? 'orbiter' : 'drone';
    enemies.push(makeEnemy(t2, 420 + Math.round(rng()*(width-800)), 220 + Math.round(rng()*80)));
  }

  // 精英单位：每张横版关 1 只（相对 v1.4 密度翻倍）
  var sgE = segs[Math.floor(segs.length*0.62)];
  var exE = sgE[0] + (sgE[1]-sgE[0])*0.5;
  var eType = diff >= 7 ? 'gunship' : (diff >= 5 ? (rng() < 0.5 ? 'shield' : 'gunship') : (rng() < 0.5 ? 'sentry' : 'turret'));
  var eliteUnit = makeElite(eType, Math.round(exE), 240);
  eliteUnit.eliteLevel = levelIndex+1;
  enemies.push(eliteUnit);

  platforms.forEach(function(p){
    var n = p.w >= 150 ? 3 : 2;
    for(var k=0;k<n;k++){
      items.push({x:p.x+16+k*(p.w-42)/Math.max(1,n-1), y:p.y-44, w:14, h:14, type:'energy', t:Math.random()*6, spin:0});
    }
  });
  pits.forEach(function(p){
    items.push({x:p.x+p.w/2-16, y:GY-74, w:14, h:14, type:'energy', t:0, spin:0});
  });

  var repairs = 1 + (diff >= 6 ? 1 : 0);
  for(var r=0;r<repairs;r++){
    var sg2 = segs[Math.floor(rng()*segs.length)];
    items.push({x:Math.round(sg2[0]+120+rng()*Math.max(40,(sg2[1]-sg2[0]-260))), y:430, w:18, h:18, type:'repair', t:0, spin:0});
  }
  // 武器箱（随机未拥有武器）
  var sg3 = segs[Math.floor(segs.length*0.6)];
  items.push({x:Math.round(sg3[0] + Math.min(200, (sg3[1]-sg3[0])/2)), y:GY-46, w:20, h:20, type:'weapon', t:0, spin:0});

  // 合成台
  var sgBench = segs[Math.floor(segs.length*0.35)];
  benches.push({x:Math.round(sgBench[0] + (sgBench[1]-sgBench[0])*0.5), y:GY});
  shop = makeShop(levelIndex);

  level.checkpointX = 0;
  level.checkpointOn = false;
  exitX = width - 90;
}

function genBossLevel(def){
  solids = [{x:0,y:GY,w:def.width,h:H-GY,leftPit:false,rightPit:false}];
  pits = []; platforms = []; hazards = []; enemies = []; items = []; benches = [];
  var ps = [[0.12,344,160],[0.26,256,150],[0.44,330,160],[0.58,244,140],[0.72,340,150]];
  var i;
  for(i=0;i<ps.length;i++){
    var px = Math.round(def.width*ps[i][0]);
    platforms.push({x:px, y:ps[i][1], w:ps[i][2], h:16});
    for(var k=0;k<3;k++){
      items.push({x:px+16+k*(ps[i][2]-42)/2, y:ps[i][1]-44, w:14, h:14, type:'energy', t:0, spin:0});
    }
  }
  items.push({x:100, y:430, w:18, h:18, type:'repair', t:0, spin:0});
  items.push({x:def.width-220, y:430, w:18, h:18, type:'repair', t:0, spin:0});
  level.checkpointX = 0;
  level.checkpointOn = false;
  exitX = def.width - 90;
}

var exitX = 0;

function buildLevel(idx){
  var def = LEVEL_DEFS[idx];
  shop = null;
  level = def; levelW = def.width; levelIndex = idx;
  pbullets=[]; ebullets=[]; particles=[]; mines=[]; effects=[]; pendingBeams=[]; traps=[];
  if(def.type === 'boss') genBossLevel(def);
  else genRunLevel(def);
  boss = def.type === 'boss' ? makeBoss(def.boss) : null;
  level.objective = makeObjective(idx, def);
}

/* ============================================================
   11. 敌人
   ============================================================ */
function levelHpScale(){ var lv = levelIndex||0; return 1 + lv*0.16 + Math.pow(lv,1.45)*0.018; }
function levelDmgScale(){ var lv = levelIndex||0; return 1 + lv*0.018; }
function bossHpScale(){ var lv = levelIndex||0; return 1 + lv*0.09; }
function makeEnemy(type, x, y){
  var e = {type:type, x:x, y:y||0, w:30, h:26, hp:3, maxHp:3, flash:0, t:Math.random()*80, uid:++uidSeq};
  if(type === 'sentry'){
    e.w=34; e.h=26; e.y=GY-26; e.hp=3; e.maxHp=3; e.vx=1.15;
    var rg = groundRangeAt(x);
    e.minX = rg[0]; e.maxX = rg[1]-e.w;
    e.x = clamp(x, e.minX, e.maxX);
    e.anim = Math.random()*10;
  } else if(type === 'drone'){
    e.w=32; e.h=24; e.hp=2; e.maxHp=2; e.baseX=x; e.baseY=y; e.y=y; e.cd=50+Math.random()*70;
  } else if(type === 'turret'){
    e.w=36; e.h=36; e.hp=5; e.maxHp=5; e.y=GY-36; e.aim=Math.PI; e.cd=50+Math.random()*70;
  } else if(type === 'bomber'){
    e.w=30; e.h=26; e.hp=2; e.maxHp=2; e.y=GY-26; e.dir=-1;
  } else if(type === 'shield'){
    e.w=36; e.h=42; e.hp=7; e.maxHp=7; e.y=GY-42; e.dir=-1;
  } else if(type === 'gunship'){
    e.w=64; e.h=34; e.hp=9; e.maxHp=9; e.baseX=x; e.baseY=y||250; e.cd=70; e.burst=0;
  } else if(type === 'sniper'){
    e.w=32; e.h=46; e.hp=6; e.maxHp=6; e.y=GY-46; e.charge=0; e.cd=90;
  } else if(type === 'spitter'){
    e.w=36; e.h=30; e.hp=5; e.maxHp=5; e.y=GY-30; e.cd=90;
  } else if(type === 'orbiter'){
    e.w=26; e.h=26; e.hp=4; e.maxHp=4; e.baseX=x; e.baseY=y||260; e.angle=Math.random()*TAU; e.cd=60;
  }
  e.hp = Math.max(1, Math.round(e.hp * D().hp * levelHpScale()));
  e.maxHp = e.hp;
  return e;
}

var ELITE_AFFIX = {
  rage:{n:'狂暴', c:'#ff7a5c'},
  shield:{n:'护盾', c:'#7fd8ff'},
  split:{n:'分裂', c:'#c9a0ff'}
};
function makeShop(lv){
  var items = [];
  var pool = [];
  for(var i=0;i<WEAPON_BASES.length;i++){
    var d = WEAPON_BASES[i];
    if(d.dropLevel > 0 && d.dropLevel <= lv+1){
      var owned = false;
      for(var k=0;k<run.weapons.length;k++) if(run.weapons[k].bid === i) owned = true;
      if(!owned) pool.push(i);
    }
  }
  if(pool.length){
    var pick = pool[Math.floor(Math.random()*pool.length)];
    var wb = WEAPON_BASES[pick];
    items.push({kind:'weapon', bid:pick, price:60+lv*8, sold:false,
      label:wb.name, sub:'武器 · 伤害 ' + wb.dmg + ' · 冷却 ' + wb.cd + 'f'});
  }
  function addGear(force){
    var ri;
    if(force !== undefined) ri = force;
    else if(lv >= 14) ri = Math.random() < 0.18 ? 4 : 3;
    else if(lv >= 9) ri = Math.random() < 0.30 ? 3 : 2;
    else if(lv >= 4) ri = Math.random() < 0.45 ? 2 : 1;
    else ri = Math.random() < 0.55 ? 1 : 0;
    var g = makeGear(lv+1, ri);
    items.push({kind:'gear', gear:g, price:45+lv*6+g.rarity*20, sold:false,
      label:g.name, sub:'装备 · ' + RARITY[g.rarity].n + ' · ' + gearStatText(g)});
  }
  addGear(); addGear(); addGear();
  if(!hasSkill('jetpack')){
    items.push({kind:'skill', skill:'jetpack', price:240+lv*12, sold:false,
      label:'喷气背包', sub:'技能模组 · 空中按住跳跃键飞行 · 消耗能量'});
  }
  items.push({kind:'repair', price:25+lv*2, sold:false,
    label:'应急修复', sub:'回复 40 点机体完整度'});
  while(items.length < 6) addGear(2);
  return {x:150, items:items};
}
function nearShop(){
  if(!player) return false;
  return !!(shop && player && Math.abs(player.x+player.w/2 - shop.x) < 76);
}
function renderShop(){
  document.getElementById('shopScrap').innerHTML = '废料 <b>' + run.scrap + '</b>';
  var list = document.getElementById('shopList');
  clearNode(list);
  shop.items.forEach(function(it, idx){
    var d = document.createElement('div');
    d.className = 'inv shopItem';
    if(it.sold) d.style.opacity = 0.45;
    if(it.kind === 'skill'){ d.style.borderColor = '#4ff0ff'; d.style.background = 'rgba(12,42,56,.65)'; }
    var rr = it.kind === 'gear' && it.gear ? RARITY[it.gear.rarity] : null;
    d.innerHTML = '<div class="invMain"><div class="nm ' + (rr ? rr.cls : '') + '">' + it.label + '</div><div class="st">' + it.sub + '</div></div>';
    var btn = document.createElement('button');
    btn.className = 'btn';
    btn.style.padding = '9px 14px';
    btn.style.fontSize = '14px';
    btn.textContent = it.sold ? '已售出' : (it.price + ' 废料');
    btn.disabled = it.sold || run.scrap < it.price;
    btn.addEventListener('click', function(){ buyShopItem(idx); });
    d.appendChild(btn);
    list.appendChild(d);
  });
}
function buyShopItem(i){
  var it = shop && shop.items[i];
  if(!it || it.sold || run.scrap < it.price) return;
  if(it.kind === 'weapon'){
    if(run.weapons.length >= 10){ toast('武器库已满 · 先去合成台融合'); SFX.empty(); return; }
    run.weapons.push(makeWeapon(it.bid));
    // 购买入库不自动切换，保留当前武器
  } else if(it.kind === 'gear'){
    run.inventory.push(it.gear);
    quickGear = it.gear.uid; quickGearT = 720;
  } else if(it.kind === 'skill'){
    if(!grantSkill(it.skill, 'shop')) return;
  } else {
    if(player){ player.hp = Math.min(maxHp(), player.hp+40); run.hp = player.hp; }
  }
  run.scrap -= it.price;
  it.sold = true;
  SFX.equip();
  toast('已购买 · ' + it.label);
  paSay('广播：采购完成。费用从你的奖金里扣。');
  renderShop();
}
function makeElite(type, x, y){
  var e = makeEnemy(type, x, y);
  var isAir = (type === 'drone' || type === 'gunship' || type === 'orbiter');
  e.elite = true;
  e.affix = ['rage','shield','split'][Math.floor(Math.random()*3)];
  e.hp = Math.round(e.hp * 2.8);
  e.maxHp = e.hp;
  e.w = Math.round(e.w * 1.42);
  e.h = Math.round(e.h * 1.42);
  if(!isAir){
    e.y = GY - e.h;
    if(type === 'sentry'){
      var rg = groundRangeAt(x);
      e.minX = rg[0]; e.maxX = rg[1] - e.w;
      e.x = clamp(x, e.minX, e.maxX);
    }
  }
  e.auraT = 0;
  e.eliteTag = 'ELITE';
  return e;
}

function groundRangeAt(x){
  for(var i=0;i<solids.length;i++){
    var s = solids[i];
    if(x >= s.x && x <= s.x+s.w) return [s.x+24, s.x+s.w-24];
  }
  return [x-60, x+60];
}

function bossArena(b){
  b.minX = 130;
  b.maxX = Math.max(260, levelW - b.w - 90);
}
function makeBoss(type){
  var map = {
    press:{title:'TITAN-PRESS · 破碎机', w:150, h:172, hp:Math.round(90*D().hp*bossHpScale()*3.0)},
    core:{title:'FORGE-CORE · 核心熔炉', w:148, h:168, hp:Math.round(150*D().hp*bossHpScale()*3.0)},
    hive:{title:'THE HIVE · 蜂巢母体', w:150, h:140, hp:Math.round(190*D().hp*bossHpScale()*3.0)},
    warden:{title:'THE WARDEN · 熔炉守卫者', w:170, h:190, hp:Math.round(300*D().hp*bossHpScale()*3.0)}
  };
  var m = map[type] || map.core;
  var b = {type:type, title:m.title, x:levelW-m.w-150, y:0, w:m.w, h:m.h,
    hp:m.hp, maxHp:m.hp, active:false, dead:false, t:0, flash:0,
    vx:-1, vy:0, mode:'idle', modeT:0, press:0, anim:0, baseY:0, minX:0, maxX:0, speedMul:1.45};
  if(type === 'press'){ b.y = GY-m.h; b.baseY = b.y; b.vx = -0.85; }
  else if(type === 'core'){ b.baseY = GY-m.h-110; b.y = b.baseY; b.vx = -1.0; }
  else if(type === 'hive'){ b.baseY = GY-m.h-160; b.y = b.baseY; b.vx = -1.5; }
  else { b.y = GY-m.h; b.baseY = b.y; b.vx = -0.9; }
  bossArena(b);
  return b;
}

/* ============================================================
   12. 玩家
   ============================================================ */
function makePlayer(){
  return {x:80, y:GY-38, w:26, h:38, vx:0, vy:0, onGround:false, onPlatform:false, drop:0,
          coyote:0, jumps:0, face:1, jetpack:hasSkill('jetpack'), jetOn:false, jetEmpty:false,
          shield:hasSkill('shield'), shieldOn:false, shieldKeyDown:false, shieldFlash:0,
          dashT:0, dashCd:0, dashDir:1,
          hp:run.hp, maxHp:maxHp(), energy:clamp(run.energy,0,100),
          weapon:run.weapons[run.weaponIdx] ? run.weapons[run.weaponIdx].uid : 0,
          cd:0, muzzle:0, inv:0, anim:0, recoilT:0, part:null};
}
function curWeapon(){
  for(var i=0;i<run.weapons.length;i++){
    if(run.weapons[i].uid === player.weapon) return run.weapons[i];
  }
  run.weaponIdx = 0;
  player.weapon = run.weapons[0].uid;
  return run.weapons[0];
}
function setWeaponSlot(i){
  if(i < 0 || i >= run.weapons.length) return;
  if(player.weapon === run.weapons[i].uid) return;
  player.weapon = run.weapons[i].uid;
  run.weaponIdx = i;
  player.cd = Math.max(player.cd, 5);
  toast(run.weapons[i].name);
}
function cycleWeapon(dir){
  if(!run.weapons.length) return;
  var cur = 0;
  for(var i=0;i<run.weapons.length;i++) if(run.weapons[i].uid === player.weapon) cur = i;
  setWeaponSlot((cur+dir+run.weapons.length)%run.weapons.length);
}
function addWeapon(w){
  if(run.weapons.length >= 10){
    player.energy = Math.min(100, player.energy + 25);
    score += 40;
    toast('武器库已满 → 能量 +25');
    return false;
  }
  run.weapons.push(w);
  // 拾取新武器不自动切换，保留当前武器（按 Q / 数字键切换）
  if(!player || !run.weapons.some(function(x){ return x.uid === player.weapon; })){
    run.weaponIdx = run.weapons.length-1;
    if(player) player.weapon = run.weapons[run.weaponIdx].uid;
  }
  toast('获得武器：' + w.name + ' · 按 Q 切换');
  SFX.equip();
  return true;
}

function aimAngle(){
  var cx = player.x+player.w/2, cy = player.y+player.h/2;
  // 触屏：摇杆方向即射击方向；摇杆纵向超过阈值时按摇杆角度射击（可打空中/斜向）
  if(TOUCH.on){
    var ax = TOUCH.aimX || 0, ay = TOUCH.aimY || 0;
    if(TOUCH.aimActive && Math.abs(ay) > 0.4) return Math.atan2(ay, ax);
    return player.face > 0 ? 0 : Math.PI;
  }
  if(mouse.active) return Math.atan2(mouse.y-cy, (mouse.x+cam.x)-cx);
  return player.face > 0 ? 0 : Math.PI;
}

function weaponHas(w, m){ return w.mods && w.mods.indexOf(m) >= 0; }

function recoilPower(w){
  if(w.base === 'bolt'){
    if(w.pellets > 1) return 5.6;
    if(w.pierce > 2) return 4.8;
    return 2.0;
  }
  if(w.base === 'beam') return 3.2;
  if(w.base === 'grenade') return 4.8;
  if(w.base === 'missile') return 4.0;
  if(w.base === 'saw') return 2.4;
  if(w.base === 'chain') return 1.6;
  if(w.base === 'flame') return 0.7;
  if(w.base === 'mine') return 2.2;
  return 2.0;
}
function fireWeapon(){
  if(state !== 'playing' || player.cd > 0) return;
  var w = curWeapon();
  var effCost = w.cost * (setTier('thermal') >= 4 ? 0.85 : 1);
  if(player.energy < effCost){
    player.cd = 12;
    if(toastT <= 0){ SFX.empty(); toast('能量不足 · 去收集能量球'); }
    return;
  }
  player.energy -= effCost;
  player.cd = Math.max(3, Math.round(w.cd/rateMul() * (combo >= 10 ? 0.94 : 1)));
  player.muzzle = 5;

  var a = aimAngle();
  var cx = player.x+player.w/2, cy = player.y+player.h/2;
  var ox = cx+Math.cos(a)*22, oy = cy+Math.sin(a)*22;
  var dmg = w.dmg*dmgMul();

  if(w.base === 'bolt' || w.base === 'flame'){
    var n = w.pellets || 1;
    for(var i=0;i<n;i++){
      var ang = n > 1 ? a + (i-(n-1)/2)*0.13 : a + rand(-0.03,0.03);
      pbullets.push({kind:w.base, x:ox, y:oy, vx:Math.cos(ang)*w.speed, vy:Math.sin(ang)*w.speed,
        dmg:dmg, r:w.r, life:(w.base==='flame'?9:70), color:w.color, pierce:w.pierce,
        hitSet:new Set(), mods:w.mods, wide:w.pierce>2, src:w});
    }
  } else if(w.base === 'missile'){
    var mn = w.pellets || 1;
    for(var m2=0;m2<mn;m2++){
      var mang = mn > 1 ? a + (m2-(mn-1)/2)*0.15 : a;
      pbullets.push({kind:'missile', x:ox, y:oy, vx:Math.cos(mang)*(w.speed||6), vy:Math.sin(mang)*(w.speed||6),
        dmg:dmg, r:w.r, life:130, color:w.color, hitSet:new Set(), mods:w.mods, src:w});
    }
  } else if(w.base === 'grenade'){
    pbullets.push({kind:'grenade', x:ox, y:oy, vx:Math.cos(a)*(w.speed||8), vy:Math.sin(a)*(w.speed||8)-1.4,
      dmg:dmg, r:w.r, life:120, color:w.color, mods:w.mods, src:w});
  } else if(w.base === 'saw'){
    pbullets.push({kind:'saw', x:ox, y:oy, vx:Math.cos(a)*(w.speed||11), vy:Math.sin(a)*(w.speed||11),
      dmg:dmg, r:w.r, life:52, color:w.color, hitMap:new Map(), mods:w.mods, src:w});
  } else if(w.base === 'beam'){
    beamFire(a, w, dmg);
  } else if(w.base === 'chain'){
    chainFire(w, dmg);
  } else if(w.base === 'mine'){
    if(mines.length < 8){
      mines.push({x:player.x+player.w/2-9, y:player.y+player.h-16, w:18, h:18, life:360, dmg:dmg*1.1, blink:0, armed:0, mods:w.mods});
    }
    SFX.mine();
    for(var k=0;k<4;k++){
      particles.push({x:ox,y:oy,vx:rand(-2,2),vy:rand(-2,2),life:rand(6,14),max:14,s:rand(1.4,2.6),color:w.color,kind:'spark'});
    }
  }

  if(w.base === 'bolt'){
    if(w.pellets > 1) SFX.scatter();
    else if(w.pierce > 2) SFX.rail();
    else if(w.cd <= 6) SFX.mg();
    else SFX.shoot();
  } else if(w.base === 'flame') SFX.flame();
  else if(w.base === 'missile') SFX.missile();
  else if(w.base === 'grenade') SFX.grenade();
  else if(w.base === 'saw') SFX.saw();

  var kick = recoilPower(w);
  player.vx -= Math.cos(a)*kick;
  if(Math.sin(a) < -0.55 && (player.onGround || player.jumps < 2)){
    player.vy = Math.min(player.vy, -4.4);
    player.jumps = 2;
  }
  player.recoilT = 9;
  if(kick > 3.2){
    for(var rp=0; rp<4; rp++){
      particles.push({x:cx-Math.cos(a)*18, y:cy-Math.sin(a)*18,
        vx:-Math.cos(a)*rand(1,4)+rand(-1,1), vy:-Math.sin(a)*rand(1,4)+rand(-1,1),
        life:rand(6,14), max:14, s:rand(1.2,2.6), color:'#9fd8ff', kind:'spark'});
    }
  }
  shake = Math.max(shake, w.base==='beam'?5:(w.pierce>2?6:2));
  for(var p=0;p<5;p++){
    particles.push({x:ox+rand(-2,2), y:oy+rand(-2,2),
      vx:Math.cos(a)*rand(1,4)+rand(-1,1), vy:Math.sin(a)*rand(1,4)+rand(-1,1),
      life:rand(6,14), max:14, s:rand(1.4,3), color:w.color, kind:'spark'});
  }
}

function beamFire(a, w, dmg){
  var cx = player.x+player.w/2, cy = player.y+player.h/2;
  var dx = Math.cos(a), dy = Math.sin(a);
  var end = 880, hits = [], i, s, e, d, x, y;
  for(d=24; d<900; d+=8){
    x = cx+dx*d; y = cy+dy*d;
    if(x < 0 || x > levelW || y < 0 || y > H){ end = d; break; }
    end = d;
    var blocked = false;
    for(i=0;i<solids.length;i++){
      s = solids[i];
      if(x > s.x && x < s.x+s.w && y > s.y && y < s.y+s.h){ blocked = true; break; }
    }
    if(!blocked){
      for(i=0;i<traps.length;i++){
        var tr = traps[i];
        if(!tr.dead && x > tr.x-18 && x < tr.x+18 && y > GY-52 && y < GY){ triggerTrap(tr); blocked = true; break; }
      }
    }
    if(blocked){ end = d; break; }
    for(i=0;i<enemies.length;i++){
      e = enemies[i];
      if(e.hp > 0 && x > e.x && x < e.x+e.w && y > e.y && y < e.y+e.h && hits.indexOf(e) < 0) hits.push(e);
    }
    if(boss && boss.active && !boss.dead && x > boss.x && x < boss.x+boss.w && y > boss.y && y < boss.y+boss.h &&
       hits.indexOf(boss) < 0) hits.push(boss);
  }
  for(i=0;i<hits.length;i++){
    var t = hits[i];
    damageTarget(t, dmg);
    applyOnHit({mods:w.mods, dmg:dmg, color:w.color}, t, t.x+t.w/2, t.y+t.h/2);
  }
  effects.push({kind:'beam', x1:cx, y1:cy, x2:cx+dx*end, y2:cy+dy*end, life:8, max:8, color:w.color});
  shake = Math.max(shake, 5);
  SFX.beam();
}

function nearestTarget(x, y, radius){
  var best=null, bd=radius;
  for(var i=0;i<enemies.length;i++){
    var e = enemies[i];
    if(e.hp <= 0) continue;
    var d = dist(x,y,e.x+e.w/2,e.y+e.h/2);
    if(d < bd){ bd = d; best = e; }
  }
  if(boss && boss.active && !boss.dead){
    var db = dist(x,y,boss.x+boss.w/2,boss.y+boss.h/2);
    if(db < bd){ bd = db; best = boss; }
  }
  return best;
}

function chainFire(w, dmg){
  var cx = player.x+player.w/2, cy = player.y+player.h/2;
  var pts = [{x:cx,y:cy}], used = [], curX=cx, curY=cy, n;
  for(n=0;n<4;n++){
    var best=null, bd=1e9, i;
    for(i=0;i<enemies.length;i++){
      var e = enemies[i];
      if(e.hp <= 0 || used.indexOf(e) >= 0) continue;
      var d = dist(curX,curY,e.x+e.w/2,e.y+e.h/2);
      var lim = n===0 ? 440 : 250;
      if(d < lim && d < bd){ bd = d; best = e; }
    }
    if(n === 0 && boss && boss.active && !boss.dead && used.indexOf(boss) < 0){
      var db = dist(curX,curY,boss.x+boss.w/2,boss.y+boss.h/2);
      if(db < 440 && db < bd){ bd = db; best = boss; }
    }
    if(!best) break;
    used.push(best);
    curX = best.x+best.w/2; curY = best.y+best.h/2;
    pts.push({x:curX,y:curY});
    damageTarget(best, dmg);
    applyOnHit({mods:w.mods, dmg:dmg, color:w.color}, best, curX, curY);
  }
  effects.push({kind:'chain', pts:pts, life:11, max:11, color:w.color});
  if(pts.length > 1){ shake = Math.max(shake,3); SFX.chain(); }
}

function applyOnHit(b, target, x, y){
  var mods = b.mods || [];
  if(mods.indexOf('explosive') >= 0) explode(x, y, 42, b.dmg*0.85, b.color||'#ffb347');
  if(mods.indexOf('mine') >= 0 && mines.length < 6){
    mines.push({x:x-9, y:y-9, w:18, h:18, life:260, dmg:b.dmg*0.8, blink:0, armed:0, mods:[]});
  }
  if(mods.indexOf('chain') >= 0) chainBurst(x, y, target, b.dmg*0.55, b.color||'#b38bff');
  if(mods.indexOf('burn') >= 0 && target && target.hp > 0){
    target.hp -= b.dmg*0.3;
    target.flash = 4;
    for(var i=0;i<3;i++){
      particles.push({x:x+rand(-6,6), y:y+rand(-6,6), vx:rand(-1,1), vy:rand(-2,-0.3),
        life:rand(8,18), max:18, s:rand(1.5,3), color:'#ff8a3d', kind:'spark'});
    }
  }
  if(mods.indexOf('vamp') >= 0 && target && target.hp <= 0){
    player.energy = Math.min(100, player.energy + 9);
  }
}

function chainBurst(x, y, exclude, dmg, color){
  var targets = [], i;
  for(i=0;i<enemies.length;i++){
    var e = enemies[i];
    if(e === exclude || e.hp <= 0) continue;
    if(dist(x,y,e.x+e.w/2,e.y+e.h/2) < 190) targets.push(e);
    if(targets.length >= 2) break;
  }
  if(!targets.length) return;
  var pts = [{x:x,y:y}];
  for(i=0;i<targets.length;i++){
    var t = targets[i];
    pts.push({x:t.x+t.w/2, y:t.y+t.h/2});
    damageEnemy(t, dmg);
  }
  effects.push({kind:'chain', pts:pts, life:8, max:8, color:color});
}

function damageTarget(t, dmg){
  if(!t) return;
  if(t === boss){
    if(!boss.active || boss.dead) return;
    boss.hp -= dmg;
    boss.flash = 6;
    hitstop = Math.max(hitstop, 2);
    SFX.hit();
    for(var i=0;i<5;i++){
      particles.push({x:t.x+rand(0,t.w), y:t.y+rand(0,t.h), vx:rand(-2,2), vy:rand(-2,2),
        life:rand(6,16), max:16, s:rand(1.2,2.8), color:'#ffe9a8', kind:'spark'});
    }
  } else damageEnemy(t, dmg);
}

function hurtPlayer(dmg, fromX){
  if(player.inv > 0 || state !== 'playing') return;
  dmg = dmg * D().dmg * levelDmgScale();
  if(setTier('siege') >= 4) dmg *= 0.88;
  if(player.part && player.part.kind === 'shield') dmg *= 0.5;
  dmg = Math.max(1, Math.round(dmg));
  if(player.shieldOn && player.energy > 0.5 && hasSkill('shield')){
    var shieldCost = dmg * 2.4;
    if(player.energy >= shieldCost){
      player.energy = Math.max(0, player.energy - shieldCost);
      player.shieldFlash = 20;
      player.inv = 22;
      shake = Math.max(shake, 7);
      SFX.shieldHit();
      for(var si=0;si<14;si++){
        var sa = TAU * si/14;
        particles.push({x:player.x+player.w/2+Math.cos(sa)*26, y:player.y+player.h/2+Math.sin(sa)*26,
          vx:Math.cos(sa)*2.2, vy:Math.sin(sa)*2.2, life:rand(12,24), max:24, s:rand(1.6,3), color:'#9fc8ff', kind:'spark'});
      }
      return;
    }
    var absorbed = player.energy / 2.4;
    dmg = Math.max(1, Math.round(dmg - absorbed));
    player.energy = 0;
    player.shieldOn = false;
    player.shieldFlash = 20;
    toast('护盾能量耗尽 · 冲击穿透');
  }
  player.hp -= dmg;
  levelDamage += dmg;
  if(player.hp > 0 && player.hp <= maxHp()*0.3 && !level.paLow){
    level.paLow = true;
    paSay('机体完整度告急。广播：建议撤退，但公司不报销。');
  }
  player.inv = 78;
  shake = Math.max(shake, 12);
  SFX.hurt();
  var dir = (player.x+player.w/2) < fromX ? -1 : 1;
  hurtFxT = 26; hurtFxDir = dir;
  player.vx = dir*6;
  player.vy = -6;
  for(var i=0;i<16;i++){
    particles.push({x:player.x+player.w/2, y:player.y+player.h/2, vx:rand(-4,4), vy:rand(-5,2),
      life:rand(10,26), max:26, s:rand(1.5,3.6),
      color:i%3===0?'#ffffff':'#ff8a5c', kind:'spark'});
  }
  if(player.hp <= 0){ player.hp = 0; die(); }
}

function die(){
  if(state !== 'playing') return;
  state = 'dying';
  deathT = 84;
  shake = 22;
  for(var i=0;i<44;i++){
    particles.push({x:player.x+player.w/2, y:player.y+player.h/2, vx:rand(-7,7), vy:rand(-8,3),
      life:rand(20,50), max:50, s:rand(2,5),
      color:i%4===0?'#7dfaff':(i%3===0?'#ffd166':'#ff7a45'), kind:'spark'});
  }
  SFX.boom(); SFX.lose();
  profile.deaths++;
  if(run && run.daily) recordDaily(false, run.runScore + score);
  writeProfile();
  checkAchievements();
}

function tryDash(){
  if(state !== 'playing' || !player || player.hp <= 0) return;
  var P = player;
  if(P.dashCd > 0) return;
  if(P.energy < 6){ toast('能量不足 · 冲刺需要 6 点'); SFX.empty(); return; }
  var dir = (keys.KeyA||keys.ArrowLeft) ? -1 : ((keys.KeyD||keys.ArrowRight) ? 1 : (P.face||1));
  P.energy = Math.max(0, P.energy - 6);
  P.dashT = 9; P.dashCd = 26; P.dashDir = dir; P.face = dir;
  P.inv = Math.max(P.inv, 8);
  shake = Math.max(shake, 4);
  SFX.dash();
  for(var i=0;i<10;i++){
    particles.push({x:P.x+P.w/2+rand(-6,6), y:P.y+P.h/2+rand(-10,10),
      vx:-dir*rand(1.5,4), vy:rand(-1.4,1.4), life:rand(8,18), max:18, s:rand(1.4,3.4),
      color:i%3===0?'#ffd166':'#7dfaff', kind:'spark'});
  }
}
function respawnPoint(){
  return {x:70, y:GY-140};
}

function pitFall(){
  player.hp -= 20;
  levelDamage += 20;
  shake = 13;
  SFX.hurt();
  if(player.hp <= 0){ player.hp = 0; die(); return; }
  var rp = respawnPoint();
  player.x = rp.x; player.y = rp.y;
  player.vx = 0; player.vy = 0;
  player.inv = 100;
}

function moveAndCollide(e){
  var i, s, prevBottom;
  e.x += e.vx;
  for(i=0;i<solids.length;i++){
    s = solids[i];
    if(overlap(e,s)){
      if(e.vx > 0) e.x = s.x-e.w;
      else if(e.vx < 0) e.x = s.x+s.w;
      e.vx = 0;
    }
  }
  e.x = clamp(e.x, 0, levelW-e.w);

  prevBottom = e.y+e.h;
  e.y += e.vy;
  e.onGround = false;
  e.onPlatform = false;
  for(i=0;i<solids.length;i++){
    s = solids[i];
    if(overlap(e,s)){
      if(e.vy >= 0){ e.y = s.y-e.h; e.vy = 0; e.onGround = true; }
      else { e.y = s.y+s.h; e.vy = 0; }
    }
  }
  if(e.drop > 0) return;
  for(i=0;i<platforms.length;i++){
    s = platforms[i];
    if(e.vy >= 0 && prevBottom <= s.y+2 && e.y+e.h >= s.y && e.x+e.w > s.x+2 && e.x < s.x+s.w-2){
      e.y = s.y-e.h;
      e.vy = 0;
      e.onGround = true;
      e.onPlatform = true;
    }
  }
}

function updatePlayer(){
  var P = player;
  var left = keys.KeyA||keys.ArrowLeft, right = keys.KeyD||keys.ArrowRight;
  var down = keys.KeyS||keys.ArrowDown;

  if(P.inv > 0) P.inv--;
  if(P.cd > 0) P.cd--;
  if(P.muzzle > 0) P.muzzle--;
  if(P.drop > 0) P.drop--;
  if(P.recoilT > 0) P.recoilT--;
  if(P.part){
    P.part.t--;
    if(P.part.t <= 0){
      toast('临时零件已失效');
      P.part = null;
    }
  }
  P.energy = Math.min(100, P.energy + 0.048*engMul());

  var ax = 0;
  if(left) ax -= 1;
  if(right) ax += 1;
  var spd = spdMul();
  if(ax !== 0){
    P.vx += ax*1.15;
    if(TOUCH.on) P.face = ax;
    else if(P.onGround && !mouse.active) P.face = ax;
  } else {
    P.vx *= P.onGround ? 0.74 : 0.93;
    if(Math.abs(P.vx) < 0.05) P.vx = 0;
  }
  var cap = 4.75*spd + (P.recoilT > 0 ? 3.4 : 0);
  P.vx = clamp(P.vx, -cap, cap);

  if(!TOUCH.on && mouse.active){
    var aim = aimAngle();
    if(Math.abs(Math.cos(aim)) > 0.28) P.face = Math.cos(aim) > 0 ? 1 : -1;
  }
  if(TOUCH.on && TOUCH.aimActive){
    var _ta = aimAngle(), _ca = Math.cos(_ta);
    if(Math.abs(_ca) > 0.22) P.face = _ca > 0 ? 1 : -1;
  }

  if(jumpBuffer > 0 && P.onPlatform && down && P.onGround){
    P.drop = 12; P.onGround = false; P.onPlatform = false; P.y += 4; jumpBuffer = 0; SFX.drop();
    for(var d=0; d<8; d++){
      particles.push({x:P.x+P.w/2+rand(-6,6), y:P.y+P.h-2, vx:rand(-1.4,1.4), vy:rand(-1,-0.2),
        life:rand(8,18), max:18, s:rand(1.2,2.4), color:'#8fb4d6', kind:'smoke'});
    }
  } else if(jumpBuffer > 0 && (P.coyote > 0 || P.jumps < 2)){
    if(P.onGround || P.coyote > 0){
      P.vy = -13.2*jumpMul();
      P.jumps = 1; P.coyote = 0; SFX.jump();
    } else {
      P.vy = -11.7*jumpMul();
      P.jumps = 2; SFX.dbl();
      for(var i=0;i<10;i++){
        particles.push({x:P.x+P.w/2+rand(-4,4), y:P.y+P.h, vx:rand(-1.6,1.6), vy:rand(1,3.4),
          life:rand(8,18), max:18, s:rand(1.4,3), color:'#7dfaff', kind:'spark'});
      }
    }
    jumpBuffer = 0;
  }

  var jetSlot = skillSlotOf('jetpack');
  var jetHold = (jetSlot >= 0 && keys[SKILL_KEYS[jetSlot]]);
  var jetActive = !!(P.jetpack && jetSlot >= 0 && jetHold && !P.onGround && P.energy > 0.01);
  P.jetOn = jetActive;
  if(jetActive){
    P.vy -= 1.35;
    if(P.vy < -5.4) P.vy = -5.4;
    P.energy = Math.max(0, P.energy - 1.14);
    if(tick % 2 === 0){
      particles.push({x:P.x+P.w/2+rand(-3,3), y:P.y+P.h-2, vx:rand(-1.2,1.2), vy:rand(2,4.5),
        life:rand(8,16), max:16, s:rand(1.4,3.2), color:Math.random()<0.3?'#ffd166':'#7dfaff', kind:'spark'});
    }
    if(tick % 9 === 0) SFX.jet();
    if(P.energy <= 0 && !P.jetEmpty){
      P.jetOn = false;
      P.jetEmpty = true;
      toast('能量耗尽 · 喷气背包熄火');
    }
  }
  if(P.onGround || P.energy > 20) P.jetEmpty = false;

  /* 护盾：按技能键开/关，开启后缓慢耗能，受击时在 hurtPlayer 里按伤害扣能 */
  var shSlot = skillSlotOf('shield');
  var shKey = shSlot >= 0 && !!keys[SKILL_KEYS[shSlot]];
  if(shKey && !P.shieldKeyDown){
    P.shieldKeyDown = true;
    if(P.shield){
      if(P.shieldOn){
        P.shieldOn = false; toast('护盾关闭'); SFX.empty();
      } else if(P.energy > 6){
        P.shieldOn = true; toast('护盾展开 · 能量持续消耗'); SFX.equip();
      } else {
        toast('能量不足 · 护盾无法展开'); SFX.empty();
      }
    }
  } else if(!shKey) P.shieldKeyDown = false;
  if(shSlot < 0 && P.shieldOn) P.shieldOn = false;
  if(P.shieldOn){
    P.energy = Math.max(0, P.energy - 0.055);
    if(P.energy <= 0){ P.shieldOn = false; toast('护盾能量耗尽'); SFX.empty(); }
  }
  if(P.shieldFlash > 0) P.shieldFlash--;

  /* 冲刺：右键 / 触屏「冲」，消耗 6 点能量，短促位移 */
  if(P.dashT > 0){
    P.dashT--;
    P.vx = P.dashDir * 10.5;
    P.vy = 0;
    if(tick % 2 === 0){
      particles.push({x:P.x+P.w/2-P.dashDir*10+rand(-3,3), y:P.y+P.h/2+rand(-9,9),
        vx:-P.dashDir*rand(1,3), vy:rand(-0.6,0.6), life:rand(8,16), max:16, s:rand(1.4,3.2),
        color:Math.random()<0.4?'#ffd166':'#7dfaff', kind:'spark'});
    }
  }
  if(P.dashCd > 0) P.dashCd--;
  P.vy += 0.66;
  if(down && !P.onGround) P.vy += 0.95;
  if(!jumpHeld && P.vy < -4.6) P.vy = -4.6;
  P.vy = Math.min(P.vy, 22);

  moveAndCollide(P);

  if(P.onGround){ P.coyote = 7; P.jumps = 0; }
  else if(P.coyote > 0) P.coyote--;

  if(jumpBuffer > 0) jumpBuffer--;

  if(P.onGround && Math.abs(P.vx) > 0.4) P.anim += 1;
  else P.anim += 0.25;

  if(P.y > H+70) pitFall();

  if((mouse.down || keys.KeyJ) && state === 'playing') fireWeapon();
}

/* ============================================================
   13. 弹道 / 爆炸
   ============================================================ */
function explode(x, y, radius, dmg, color){
  var i, e;
  for(i=0;i<enemies.length;i++){
    e = enemies[i];
    if(e.hp <= 0) continue;
    if(dist(x,y,e.x+e.w/2,e.y+e.h/2) < radius+Math.max(e.w,e.h)*0.3) damageEnemy(e, dmg);
  }
  if(boss && boss.active && !boss.dead && dist(x,y,boss.x+boss.w/2,boss.y+boss.h/2) < radius+70){
    damageTarget(boss, dmg);
  }
  for(i=0;i<18;i++){
    particles.push({x:x+rand(-8,8), y:y+rand(-8,8), vx:rand(-5,5), vy:rand(-5,3),
      life:rand(10,30), max:30, s:rand(2,5), color:i%3===0?'#fff6c0':color, kind:'spark'});
  }
  for(i=0;i<4;i++){
    particles.push({x:x+rand(-10,10), y:y+rand(-10,10), vx:rand(-0.8,0.8), vy:rand(-1.6,-0.4),
      life:rand(24,48), max:48, s:rand(4,9), color:'#5d7288', kind:'smoke'});
  }
  shake = Math.max(shake, 10);
  SFX.boom();
}

function updatePlayerBullets(){
  var i, j, b, s, e, dead;
  for(i=pbullets.length-1;i>=0;i--){
    b = pbullets[i];
    dead = false;

    if(b.kind === 'missile'){
      var tgt = nearestTarget(b.x, b.y, 400);
      if(tgt){
        var want = Math.atan2(tgt.y+tgt.h/2-b.y, tgt.x+tgt.w/2-b.x);
        var cur = Math.atan2(b.vy, b.vx);
        var diff = Math.atan2(Math.sin(want-cur), Math.cos(want-cur));
        var na = cur + clamp(diff, -0.14, 0.14);
        var sp = Math.min(9, Math.sqrt(b.vx*b.vx+b.vy*b.vy) + 0.16);
        b.vx = Math.cos(na)*sp; b.vy = Math.sin(na)*sp;
      }
    } else if(b.kind === 'grenade'){
      b.vy += 0.24;
    } else if(b.kind === 'saw'){
      if(b.life === 26){ b.vx *= -1; b.vy *= -1; }
    }

    b.life--;
    if(b.life <= 0) dead = true;
    b.x += b.vx; b.y += b.vy;
    if(b.x < -40 || b.x > levelW+40 || b.y < -50 || b.y > H+50) dead = true;

    if(!dead){
      for(j=0;j<solids.length;j++){
        s = solids[j];
        if(circleRect(b.x, b.y, b.r, s)){
          if(b.kind === 'grenade' || b.kind === 'missile'){
            explode(b.x, b.y, b.kind==='grenade'?68:44, b.dmg, b.color);
            if(b.mods && b.mods.indexOf('mine') >= 0 && mines.length < 6){
              mines.push({x:b.x-9, y:b.y-9, w:18, h:18, life:260, dmg:b.dmg*0.7, blink:0, armed:0, mods:[]});
            }
          } else {
            for(var k=0;k<4;k++){
              particles.push({x:b.x,y:b.y,vx:rand(-1.6,1.6),vy:rand(-1.6,1.6),life:rand(4,10),max:10,s:rand(1,2),color:'#a9d7ff',kind:'spark'});
            }
          }
          dead = true;
          break;
        }
      }
    }

    if(!dead){
      for(j=0;j<traps.length;j++){
        var tr = traps[j];
        if(tr.dead) continue;
        if(circleRect(b.x, b.y, b.r, {x:tr.x-18, y:GY-52, w:36, h:52})){
          tr.hp--;
          for(var tk=0; tk<6; tk++){
            particles.push({x:b.x,y:b.y,vx:rand(-2,2),vy:rand(-2,2),life:rand(5,12),max:12,s:rand(1,2.4),color:'#ffd166',kind:'spark'});
          }
          if(tr.hp <= 0) triggerTrap(tr);
          dead = true;
          break;
        }
      }
    }

    if(!dead){
      for(j=0;j<enemies.length;j++){
        e = enemies[j];
        if(e.hp <= 0) continue;
        if(!circleRect(b.x, b.y, b.r, e)) continue;

        if(e.type === 'shield' && b.kind !== 'grenade' && b.kind !== 'missile'){
          var front = (e.dir > 0) ? (b.x > e.x+e.w*0.45 && b.vx < 0) : (b.x < e.x+e.w*0.55 && b.vx > 0);
          if(front){
            for(var sp2=0;sp2<5;sp2++){
              particles.push({x:b.x,y:b.y,vx:rand(-2,2),vy:rand(-2,2),life:rand(4,10),max:10,s:rand(1,2.4),color:'#cfe9ff',kind:'spark'});
            }
            dead = true;
            break;
          }
        }

        if(b.kind === 'saw'){
          var lastHit = b.hitMap.get(e);
          if(lastHit !== undefined && tick-lastHit < 12) continue;
          b.hitMap.set(e, tick);
        } else {
          if(b.hitSet.has(e)) continue;
          b.hitSet.add(e);
        }

        if(b.kind === 'grenade' || b.kind === 'missile'){
          explode(b.x, b.y, b.kind==='grenade'?68:44, b.dmg, b.color);
          dead = true;
        } else {
          damageEnemy(e, b.dmg);
          applyOnHit(b, e, b.x, b.y);
          b.pierce--;
          if(b.pierce <= 0) dead = true;
        }
        if(dead) break;
      }
    }

    if(!dead && boss && boss.active && !boss.dead){
      if(circleRect(b.x, b.y, b.r, {x:boss.x+10,y:boss.y+10,w:boss.w-20,h:boss.h-10})){
        if(b.kind === 'grenade' || b.kind === 'missile'){
          explode(b.x, b.y, b.kind==='grenade'?68:44, b.dmg, b.color);
          dead = true;
        } else if(!b.hitSet.has(boss)){
          b.hitSet.add(boss);
          damageTarget(boss, b.dmg);
          applyOnHit(b, boss, b.x, b.y);
          b.pierce--;
          if(b.pierce <= 0) dead = true;
        }
      }
    }

    if(dead){
      for(var q=0;q<3;q++){
        particles.push({x:b.x,y:b.y,vx:rand(-1.2,1.2),vy:rand(-1.2,1.2),life:rand(4,9),max:9,s:rand(1,2),color:b.color,kind:'spark'});
      }
      pbullets.splice(i,1);
    }
  }
}

function updateEnemyBullets(){
  for(var i=ebullets.length-1;i>=0;i--){
    var b = ebullets[i], dead = false;
    b.x += b.vx; b.y += b.vy; b.life--;
    if(b.life <= 0 || b.x < -40 || b.x > levelW+40 || b.y < -60 || b.y > H+60) dead = true;
    if(!dead && player.inv <= 0 && circleRect(b.x, b.y, b.r, player)){ hurtPlayer(b.dmg, b.x); dead = true; }
    if(!dead){
      for(var j=0;j<solids.length;j++){
        if(circleRect(b.x, b.y, b.r, solids[j])){ dead = true; break; }
      }
    }
    if(dead) ebullets.splice(i,1);
  }
}

function updateMines(){
  for(var i=mines.length-1;i>=0;i--){
    var m = mines[i];
    m.life--; m.blink++; m.armed++;
    var hit = false, j;
    for(j=0;j<enemies.length;j++){
      var e = enemies[j];
      if(e.hp <= 0) continue;
      if(dist(m.x+9, m.y+9, e.x+e.w/2, e.y+e.h/2) < 30){ hit = true; break; }
    }
    if(boss && boss.active && !boss.dead && dist(m.x+9, m.y+9, boss.x+boss.w/2, boss.y+boss.h/2) < 58) hit = true;
    if(hit){ explode(m.x+9, m.y+9, 44, m.dmg, '#ffb347'); mines.splice(i,1); continue; }
    if(m.life <= 0) mines.splice(i,1);
  }
}

function updateEffects(){
  for(var i=effects.length-1;i>=0;i--){
    effects[i].life--;
    if(effects[i].life <= 0) effects.splice(i,1);
  }
  for(var j=pendingBeams.length-1;j>=0;j--){
    var pb = pendingBeams[j];
    pb.t--;
    if(pb.t <= 0){
      var hits = pointLineDist(player.x+player.w/2, player.y+player.h/2, pb.x1, pb.y1, pb.x2, pb.y2) < 18;
      if(hits && player.inv <= 0) hurtPlayer(pb.dmg, pb.x2);
      effects.push({kind:'beam', x1:pb.x1, y1:pb.y1, x2:pb.x2, y2:pb.y2, life:10, max:10, color:'#ff5964'});
      shake = Math.max(shake, 10);
      pendingBeams.splice(j,1);
    }
  }
}
function pointLineDist(px,py,x1,y1,x2,y2){
  var dx = x2-x1, dy = y2-y1;
  var l2 = dx*dx+dy*dy;
  if(l2 === 0) return dist(px,py,x1,y1);
  var t = clamp(((px-x1)*dx+(py-y1)*dy)/l2, 0, 1);
  return dist(px,py,x1+t*dx,y1+t*dy);
}

function updateDmgTexts(){
  for(var i=dmgTexts.length-1;i>=0;i--){
    var d = dmgTexts[i];
    d.life--; d.y += d.vy; d.vy *= 0.94;
    if(d.life <= 0) dmgTexts.splice(i,1);
  }
}
function updateParticles(){
  updateDmgTexts();
  for(var i=particles.length-1;i>=0;i--){
    var p = particles[i];
    p.x += p.vx; p.y += p.vy;
    p.vy += p.kind==='smoke'?0.01:0.11;
    p.vx *= 0.975;
    p.life--;
    if(p.life <= 0) particles.splice(i,1);
  }
  if(particles.length > 560) particles.splice(0, particles.length-560);
}

/* ============================================================
   14. 敌人更新
   ============================================================ */
function enemyShot(x, y, speed, dmg, color){
  var a = Math.atan2((player.y+player.h/2)-y, (player.x+player.w/2)-x);
  ebullets.push({x:x, y:y, vx:Math.cos(a)*speed, vy:Math.sin(a)*speed, r:6, life:250, dmg:dmg, color:color||'#ff9a4d'});
}
function enemyShotAt(x, y, a, speed, dmg, color){
  ebullets.push({x:x, y:y, vx:Math.cos(a)*speed, vy:Math.sin(a)*speed, r:6, life:250, dmg:dmg, color:color||'#ff9a4d'});
}
function enemyLob(x, y, tx, ty, dmg){
  var dx = tx-x, dy = ty-y;
  var t = Math.max(24, Math.abs(dx)/4.2);
  ebullets.push({x:x, y:y, vx:dx/t, vy:dy/t-0.5*0.22*t, r:7, life:220, dmg:dmg, color:'#7cffb0', grav:0.22});
}

function damageEnemy(e, dmg){
  if(e.elite && e.affix === 'shield'){
    dmg *= 0.62;
    if(Math.random() < 0.5){
      particles.push({x:e.x+e.w/2+rand(-e.w*0.4,e.w*0.4), y:e.y+e.h/2+rand(-e.h*0.4,e.h*0.4),
        vx:rand(-1.4,1.4), vy:rand(-1.8,0.2), life:rand(8,18), max:18, s:rand(1.4,2.8), color:'#7fd8ff', kind:'spark'});
    }
  }
  e.hp -= dmg;
  if(dmg >= 0.6 && dmgTexts.length < 30){
    dmgTexts.push({x:e.x+e.w/2+rand(-7,7), y:e.y+e.h*0.35, vy:-1.6, life:34, max:34,
      txt:String(Math.round(dmg*10)/10),
      color:(dmg>=8?'#ffb347':(dmg>=4?'#ffe066':'#eafcff'))});
  }
  e.flash = 6;
  hitstop = Math.max(hitstop, 1);
  SFX.hit();
  for(var i=0;i<4;i++){
    particles.push({x:e.x+rand(0,e.w), y:e.y+rand(0,e.h), vx:rand(-2,2), vy:rand(-2,1),
      life:rand(6,16), max:16, s:rand(1.2,2.6), color:'#ffe9a8', kind:'spark'});
  }
}

function explodeEnemy(e){
  var col = e.type==='drone'?'#8be9ff':(e.type==='turret'?'#ffb26b':(e.type==='shield'?'#cfe9ff':'#ff9166'));
  for(var i=0;i<20;i++){
    particles.push({x:e.x+e.w/2,y:e.y+e.h/2,vx:rand(-5,5),vy:rand(-6,2),life:rand(14,34),max:34,s:rand(1.5,4),color:i%3===0?'#fff3c4':col,kind:'spark'});
  }
  for(var k=0;k<4;k++){
    particles.push({x:e.x+e.w/2+rand(-8,8),y:e.y+e.h/2+rand(-8,8),vx:rand(-0.6,0.6),vy:rand(-1.4,-0.3),life:rand(24,50),max:50,s:rand(4,9),color:'#5d7288',kind:'smoke'});
  }
  if(e.elite) profile.eliteKills = (profile.eliteKills||0) + 1;
  SFX.boom();
  shake = Math.max(shake, 8);
  hitstop = Math.max(hitstop, 2);

  combo++; comboT = 240; if(combo > maxCombo) maxCombo = combo;
  if(combo === 10) paSay('广播：连击 10。效率值得表扬，请继续破坏。');
  else if(combo === 20) paSay('广播：连击 20。请停止破坏公司财产。');
  var base = e.type==='turret'?160:e.type==='drone'?100:e.type==='shield'?190:e.type==='gunship'?240:e.type==='sniper'?200:e.type==='orbiter'?180:120;
  score += Math.round(base*(1+Math.min(combo,20)*0.1)*(e.elite?3:1));
  kills++;
  profile.kills++;
  var wk = curWeapon() ? curWeapon().short : '—';
  profile.weaponKills[wk] = (profile.weaponKills[wk] || 0) + 1;
  if(combo > profile.maxCombo) profile.maxCombo = combo;
  writeProfile();
  checkAchievements();
  addScrap(e.elite ? 12 : 2);
  addXp((8 + Math.round(levelIndex*1.6)) * (e.elite?4:1));

  if(e.elite){
    makeGearDrop(e, 3);
    dropPart(e);
    toast('精英击破 · 史诗装备与零件已掉落');
    if(e.affix === 'split'){
      for(var s3=0;s3<2;s3++){
        var miniType = (e.type==='drone'||e.type==='orbiter'||e.type==='gunship') ? 'drone' : 'sentry';
        var mini = makeEnemy(miniType, e.x + (s3 ? e.w*0.7 : -26), 230);
        mini.hp = Math.max(1, Math.round(mini.maxHp*0.7));
        mini.maxHp = mini.hp;
        mini.w = Math.round(mini.w*0.82); mini.h = Math.round(mini.h*0.82);
        if(miniType === 'sentry') mini.y = GY - mini.h;
        enemies.push(mini);
      }
    }
    return;
  }

  if(!hasSkill('jetpack') && Math.random() < 0.00025){
    grantSkill('jetpack', 'mob');
  }
  if(Math.random() < 0.24) dropPart(e);
  if(Math.random() < 0.34){
    items.push({x:e.x+e.w/2-7, y:e.y+e.h/2-7, w:14, h:14, type:'energy', t:0, spin:0});
  } else if(Math.random() < 0.1){
    makeGearDrop(e);
  }
}

function bomberBoom(e){
  var cx = e.x+e.w/2, cy = e.y+e.h/2;
  explode(cx, cy, 56, 1, '#ff7a45');
  if(dist(cx, cy, player.x+player.w/2, player.y+player.h/2) < 76) hurtPlayer(18, cx);
  shake = Math.max(shake, 12);
  SFX.boom();
}

function dropPart(e){
  var kind = 'thruster';
  if(e.type === 'shield') kind = 'shield';
  else if(e.type === 'turret' || e.type === 'gunship') kind = 'cannon';
  items.push({x:e.x+e.w/2-10, y:e.y+e.h/2-10, w:20, h:20, type:'part', part:kind, t:0, spin:0});
}
function updateElites(){
  for(var i=0;i<enemies.length;i++){
    var e = enemies[i];
    if(!e.elite || e.hp <= 0) continue;
    e.auraT = (e.auraT||0) + 1;
    if(e.affix === 'rage' && e.auraT % 175 === 0){
      var cx = e.x+e.w/2, cy = e.y+e.h/2;
      for(var k=0;k<6;k++){
        var a = k/6*TAU + e.auraT*0.02;
        ebullets.push({x:cx, y:cy, vx:Math.cos(a)*2.6, vy:Math.sin(a)*2.6, r:6, life:210, dmg:14, color:'#ff7a5c'});
      }
      SFX.rail();
    }
    if(Math.random() < 0.07){
      var af = ELITE_AFFIX[e.affix] || ELITE_AFFIX.rage;
      particles.push({x:e.x+rand(0,e.w), y:e.y+rand(0,e.h), vx:rand(-0.6,0.6), vy:rand(-1.2,-0.2),
        life:rand(14,30), max:30, s:rand(1.5,3), color:af.c, kind:'spark'});
    }
  }
}

function updateEnemies(){
  var px = player.x+player.w/2, py = player.y+player.h/2;
  for(var i=enemies.length-1;i>=0;i--){
    var e = enemies[i];
    if(e.hp <= 0){
      if(e.type === 'bomber') bomberBoom(e);
      explodeEnemy(e);
      enemies.splice(i,1);
      continue;
    }
    if(e.flash > 0) e.flash--;
    e.t++;

    if(e.type === 'sentry'){
      e.anim += 0.22;
      e.x += e.vx;
      if(e.x < e.minX){ e.x = e.minX; e.vx = Math.abs(e.vx); }
      if(e.x > e.maxX){ e.x = e.maxX; e.vx = -Math.abs(e.vx); }
      e.y = GY-e.h;
      if(player.inv <= 0 && overlap(player, e)) hurtPlayer(15, e.x+e.w/2);

    } else if(e.type === 'drone'){
      e.x = e.baseX + Math.sin(e.t*0.021)*46;
      e.y = e.baseY + Math.sin(e.t*0.032)*16;
      e.cd--;
      if(e.cd <= 0 && dist(px,py,e.x+e.w/2,e.y+e.h/2) < 470){ e.cd = 118; enemyShot(e.x+e.w/2, e.y+e.h*0.7, 3.2, 12); }
      if(player.inv <= 0 && overlap(player, e)) hurtPlayer(12, e.x+e.w/2);

    } else if(e.type === 'turret'){
      var ta = Math.atan2(py-(e.y+8), px-(e.x+e.w/2));
      e.aim += Math.atan2(Math.sin(ta-e.aim), Math.cos(ta-e.aim))*0.11;
      e.cd--;
      if(e.cd <= 0 && dist(px,py,e.x+e.w/2,e.y+8) < 580){ e.cd = 104; enemyShotAt(e.x+e.w/2, e.y+8, e.aim, 3.5, 14, '#ff7b4d'); }
      if(player.inv <= 0 && overlap(player, {x:e.x+4,y:e.y+10,w:e.w-8,h:e.h-10})) hurtPlayer(14, e.x+e.w/2);

    } else if(e.type === 'bomber'){
      e.dir = (px < e.x+e.w/2) ? -1 : 1;
      e.x += e.dir*0.95;
      e.y = GY-e.h;
      if(Math.abs(px-(e.x+e.w/2)) < 44 && Math.abs(py-(e.y+e.h/2)) < 56){ bomberBoom(e); enemies.splice(i,1); continue; }
      if(player.inv <= 0 && overlap(player, e)){ bomberBoom(e); enemies.splice(i,1); continue; }

    } else if(e.type === 'shield'){
      e.dir = (px < e.x+e.w/2) ? -1 : 1;
      e.x += e.dir*0.72;
      e.x = clamp(e.x, 8, levelW-46);
      e.y = GY-e.h;
      if(player.inv <= 0 && overlap(player, e)) hurtPlayer(16, e.x+e.w/2);

    } else if(e.type === 'gunship'){
      var tx = clamp(px, e.baseX-200, e.baseX+200);
      e.x += clamp((tx-e.x)*0.02, -1.2, 1.2);
      e.y = e.baseY + Math.sin(e.t*0.03)*14;
      e.cd--;
      if(e.cd <= 0 && dist(px,py,e.x+e.w/2,e.y+e.h/2) < 560){ e.cd = 150; e.burst = 3; }
      if(e.burst > 0 && e.t % 7 === 0){
        e.burst--;
        var ga = Math.atan2(py-(e.y+e.h*0.7), px-(e.x+e.w/2));
        enemyShotAt(e.x+e.w/2, e.y+e.h*0.7, ga+rand(-0.06,0.06), 4.2, 13, '#ff8a5c');
      }
      if(player.inv <= 0 && overlap(player, {x:e.x+6,y:e.y+4,w:e.w-12,h:e.h-8})) hurtPlayer(18, e.x+e.w/2);

    } else if(e.type === 'sniper'){
      e.cd--;
      if(e.charge > 0){
        e.charge--;
        if(e.charge === 0 && dist(px,py,e.x+e.w/2,e.y+16) < 900){
          var sa = Math.atan2(py-(e.y+16), px-(e.x+e.w/2));
          enemyShotAt(e.x+e.w/2, e.y+16, sa, 8.5, 22, '#ffe066');
          shake = Math.max(shake, 4);
        }
      } else if(e.cd <= 0 && dist(px,py,e.x+e.w/2,e.y+16) < 760){
        e.cd = 150; e.charge = 56;
      }
      if(player.inv <= 0 && overlap(player, {x:e.x+6,y:e.y+6,w:e.w-12,h:e.h-12})) hurtPlayer(16, e.x+e.w/2);

    } else if(e.type === 'spitter'){
      e.cd--;
      if(e.cd <= 0 && dist(px,py,e.x+e.w/2,e.y+e.h/2) < 520){
        e.cd = 120;
        enemyLob(e.x+e.w/2, e.y+10, px, py, 16);
      }
      if(player.inv <= 0 && overlap(player, e)) hurtPlayer(14, e.x+e.w/2);

    } else if(e.type === 'orbiter'){
      e.angle += 0.018;
      var rad = 150;
      var ox2 = clamp(px + Math.cos(e.angle)*rad, 20, levelW-40);
      var oy2 = clamp(py + Math.sin(e.angle)*rad*0.6, 140, GY-60);
      e.x += (ox2-e.x)*0.06;
      e.y += (oy2-e.y)*0.06;
      e.cd--;
      if(e.cd <= 0){ e.cd = 90; enemyShot(e.x+e.w/2, e.y+e.h/2, 4.6, 11, '#c9a0ff'); }
      if(player.inv <= 0 && overlap(player, e)) hurtPlayer(12, e.x+e.w/2);
    }
  }

  for(var j=0;j<ebullets.length;j++){
    var bb = ebullets[j];
    if(bb.grav) bb.vy += bb.grav;
  }
}

/* ============================================================
   15. Boss
   ============================================================ */
function bossFan(b, n){
  var cx = b.x+b.w/2, cy = b.y+b.h*0.42;
  var base = Math.atan2((player.y+player.h/2)-cy, (player.x+player.w/2)-cx);
  for(var i=0;i<n;i++){
    var a = base + (i-(n-1)/2)*0.15;
    ebullets.push({x:cx, y:cy, vx:Math.cos(a)*3.6, vy:Math.sin(a)*3.6, r:7, life:260, dmg:16, color:'#ff8a3d'});
  }
  shake = Math.max(shake, 6);
  SFX.rail();
}
function bossRing(b, n){
  var cx = b.x+b.w/2, cy = b.y+b.h*0.45;
  for(var i=0;i<n;i++){
    var a = i/n*TAU + tick*0.01;
    ebullets.push({x:cx, y:cy, vx:Math.cos(a)*3.1, vy:Math.sin(a)*3.1, r:6, life:240, dmg:14, color:'#ffd166'});
  }
  shake = Math.max(shake, 8);
  SFX.rail();
}
function bossAcid(b, n){
  var cx = b.x+b.w/2, cy = b.y+b.h*0.6;
  for(var i=0;i<n;i++){
    var tx = player.x+player.w/2 + (i-(n-1)/2)*70;
    var ty = player.y+player.h/2;
    var dx = tx-cx, dy = ty-cy;
    var t = Math.max(26, Math.abs(dx)/4);
    ebullets.push({x:cx, y:cy, vx:dx/t, vy:dy/t-0.5*0.2*t, r:8, life:200, dmg:15, color:'#7cffb0', grav:0.2});
  }
  SFX.grenade();
}
function bossSpawn(b){
  if(enemies.length > 6) return;
  var types = b.type === 'hive' ? ['bomber','bomber','orbiter'] : ['sentry','bomber'];
  for(var i=0;i<2;i++){
    enemies.push(makeEnemy(types[i%types.length], b.x-80-i*90, 240));
  }
  toast('敌方增援出现');
}
function bossSlam(b){
  hazards.push({kind:'wave', x:b.x-12, y:GY-34, w:30, h:34, vx:-3.6, life:180});
  hazards.push({kind:'wave', x:b.x+b.w-18, y:GY-34, w:30, h:34, vx:3.6, life:180});
  shake = Math.max(shake, 16);
  SFX.boom();
  if(player.onGround && Math.abs((player.x+player.w/2)-(b.x+b.w/2)) < 200) hurtPlayer(20, b.x+b.w/2);
}
function bossBeam(b){
  var cx = b.x+b.w/2, cy = b.y+b.h*0.35;
  var a = Math.atan2((player.y+player.h/2)-cy, (player.x+player.w/2)-cx);
  var len = 1100;
  pendingBeams.push({x1:cx, y1:cy, x2:cx+Math.cos(a)*len, y2:cy+Math.sin(a)*len, t:52, dmg:24});
  effects.push({kind:'beam', x1:cx, y1:cy, x2:cx+Math.cos(a)*len, y2:cy+Math.sin(a)*len,
    life:52, max:52, color:'rgba(255,90,100,0.35)'});
  SFX.boss();
}
function bossMissiles(b, n){
  for(var i=0;i<n;i++){
    var cx = b.x+b.w*0.2+i*(b.w*0.3), cy = b.y+b.h*0.4;
    ebullets.push({x:cx, y:cy, vx:-2.4, vy:-1.4, r:7, life:220, dmg:18, color:'#ff9de0', homing:true});
  }
  SFX.missile();
}

function bossDie(){
  if(!boss || boss.dead) return;
  boss.dead = true;
  boss.hp = 0;
  var reward = boss.type==='press'?1500:boss.type==='core'?2200:boss.type==='hive'?2800:3600;
  score += reward; kills++;
  profile.kills++;
  profile.bossKills = (profile.bossKills||0) + 1;
  writeProfile();
  checkAchievements();
  addScrap(50);
  shake = 34; flashScreen = 46; hitstop = 8;
  SFX.boom();
  ebullets.length = 0;
  var bcx = boss.x + boss.w/2, bcy = boss.y + boss.h*0.45;
  var bRadius = Math.max(boss.w, boss.h);
  effects.push({kind:'bossboom', x:bcx, y:bcy, life:40, max:40, r:bRadius});
  effects.push({kind:'bossboom', x:boss.x+rand(0,boss.w), y:boss.y+rand(0,boss.h*0.7),
    life:30, max:30, r:bRadius*0.6});
  var nSpark = PERF.lowFx ? 90 : 170;
  for(var k=0;k<nSpark;k++){
    var ang = rand(0, TAU), sp = rand(3, 13);
    particles.push({x:bcx+rand(-boss.w*0.35,boss.w*0.35), y:bcy+rand(-boss.h*0.35,boss.h*0.35),
      vx:Math.cos(ang)*sp, vy:Math.sin(ang)*sp - 3, life:rand(26,78), max:78, s:rand(2,6),
      color:k%5===0?'#fff6c0':(k%3===0?'#8be9ff':'#ff8a3d'), kind:'spark'});
  }
  var nDebris = PERF.lowFx ? 18 : 34;
  for(var d2=0;d2<nDebris;d2++){
    particles.push({x:bcx+rand(-boss.w*0.4,boss.w*0.4), y:bcy+rand(-boss.h*0.3,boss.h*0.3),
      vx:rand(-6,6), vy:rand(-9,-1.5), life:rand(50,110), max:110, s:rand(3,8),
      color:d2%3===0?'#6a7b86':(d2%2===0?'#9fb2bd':'#3d4a54'), kind:'debris'});
  }
  var nSmoke = PERF.lowFx ? 10 : 22;
  for(var sm=0;sm<nSmoke;sm++){
    particles.push({x:bcx+rand(-boss.w*0.4,boss.w*0.4), y:bcy+rand(-boss.h*0.3,boss.h*0.3),
      vx:rand(-1.6,1.6), vy:rand(-3,-0.6), life:rand(50,110), max:110, s:rand(10,26),
      color:sm%2?'#2a2f33':'#3b4247', kind:'smoke'});
  }
  var bossDrops = [];
  for(var g=0;g<2;g++){
    var item = makeGear(levelIndex+1, g===0 ? 4 : 3);
    run.inventory.push(item);
    bossDrops.push(item);
  }
  if(bossDrops.length){
    quickGear = bossDrops[0].uid; quickGearT = 900;
    toast('Boss 掉落：' + RARITY[bossDrops[0].rarity].n + ' ' + bossDrops[0].name + ' · 按 F 装备');
  }
  if(!hasSkill('shield') && levelIndex === 4){
    grantSkill('shield', 'boss');
  }
  if(!hasSkill('jetpack') && (levelIndex === 9 || Math.random() < 0.008)){
    grantSkill('jetpack', 'boss');
  }
  player.inv = 99999;
  BGM.setIntensity(0);
  winT = 0;
  openBossExit();
  toast('Boss 已击破 · 出口解锁');
}

/* Boss 击破后解锁关卡右端的出口，与普通关共用同一扇门 */
function openBossExit(){
  bossGateT = 1;
  var gx = levelW - 90;
  shake = Math.max(shake, 16);
  flashScreen = Math.max(flashScreen, 26);
  for(var i=0;i<40;i++){
    particles.push({x:gx+rand(-42,42), y:GY-rand(10,130), vx:rand(-2.6,2.6), vy:rand(-4.6,-0.6),
      life:rand(24,70), max:70, s:rand(1.6,4), color:i%2?'#7dffb0':'#eafcff', kind:'spark'});
  }
  SFX.equip();
}

function bossMove(b, p2){
  if(!b.minX) bossArena(b);
  if(b.x < b.minX){ b.x = b.minX; if(b.vx < 0) b.vx = Math.abs(b.vx)||1; }
  if(b.x > b.maxX){ b.x = b.maxX; if(b.vx > 0) b.vx = -Math.abs(b.vx)||-1; }

  if(b.type === 'press'){
    // 履带碾压：来回巡逻，砸地时停住
    if(b.mode === 'slam'){
      b.modeT--;
      if(b.modeT <= 0) b.mode = 'idle';
    } else {
      b.x += (b.vx || -0.85) * (p2?1.55:1.1) * b.speedMul;
      if(b.t % 220 === 0) b.vx = (player.x < b.x) ? -Math.abs(b.vx||0.85) : Math.abs(b.vx||0.85);
    }
    b.y = GY - b.h;
    b.press = b.mode === 'slam' ? Math.sin((1-b.modeT/44)*Math.PI)*54 : Math.sin(b.t*0.04)*3;

  } else if(b.type === 'core'){
    // 悬浮核心：缓慢贴脸漂移，半血后间歇冲刺
    b.y = b.baseY + Math.sin(b.t*0.03)*18;
    var tx2 = clamp(player.x + player.w/2 - b.w/2, b.minX, b.maxX);
    if(b.mode === 'dash'){
      b.modeT--;
      b.x += b.vx * 2.4 * b.speedMul;
      if(b.modeT <= 0) b.mode = 'idle';
    } else {
      b.x += clamp((tx2-b.x)*0.014, -1.05, 1.05) * (p2?1.45:1) * b.speedMul;
      if(p2 && b.t % 330 === 0){ b.mode = 'dash'; b.modeT = 24; b.vx = (tx2 > b.x) ? 1 : -1; }
    }

  } else if(b.type === 'hive'){
    // 蜂巢：横向游走，半血后俯冲压人
    if(b.mode === 'swoop'){
      b.modeT--;
      var ty = clamp(player.y - b.h*0.35, 110, GY - b.h - 24);
      b.y += clamp((ty-b.y)*0.075, -3, 3);
      b.x += (b.vx||-1.5)*0.8 * b.speedMul;
      if(b.modeT <= 0){ b.mode = 'idle'; b.baseY = b.y; }
    } else {
      b.x += (b.vx||-1.5) * (p2?1.6:1.1) * b.speedMul;
      b.y = b.baseY + Math.sin(b.t*0.05)*16;
      if(p2 && b.t % 300 === 0){ b.mode = 'swoop'; b.modeT = 84; }
    }
    if(b.x <= b.minX || b.x >= b.maxX) b.vx = -(b.vx||-1.5);

  } else {
    // 守卫者：步行逼近，跳起砸地
    var dir = (player.x + player.w/2 < b.x + b.w/2) ? -1 : 1;
    if(b.mode === 'leap'){
      b.vy += 0.62;
      b.x += b.vx;
      b.y += b.vy;
      if(b.y >= GY - b.h){
        b.y = GY - b.h; b.vy = 0; b.mode = 'idle';
        shake = Math.max(shake, 15); bossSlam(b);
      }
    } else {
      b.vx = dir * (p2?1.35:0.92) * b.speedMul;
      b.x += b.vx;
      b.y = GY - b.h;
      b.anim += Math.abs(b.vx)*0.12;
      if(b.t % (p2?200:290) === 0 && Math.abs(player.x - b.x) < 340){
        b.mode = 'leap'; b.vy = -10.8; b.vx = dir*2.4*b.speedMul;
      }
    }
  }
}

function updateBoss(){
  var b = boss;
  if(!b || b.dead) return;
  b.t++;
  if(!b.active){
    if(player.x > b.x-300){
      b.active = true; flashScreen = 34; SFX.boss();
      toast('警告：' + b.title + ' 已启动');
    }
    return;
  }
  if(b.flash > 0) b.flash--;
  if(b.hp <= 0){ bossDie(); return; }
  var p2 = b.hp <= b.maxHp*0.5;
  if(!b.phase2 && p2){
    b.phase2 = true; b.stun = 46;
    flashScreen = 26; shake = Math.max(shake, 18);
    SFX.boss();
    toast('警告：' + b.title + ' 进入第二阶段');
  }
  if(b.stun > 0){
    b.stun--;
    if(b.stun === 0) BGM.setIntensity(1);
    return;
  }
  BGM.setIntensity(p2?1:0);
  if(p2 && !b.pa2){ b.pa2 = true; paSay('广播：Boss 进入第二阶段。加班费取消。'); }
  bossMove(b, p2);

  if(b.type === 'press'){
    if(b.mode !== 'slam'){
      if(b.t % (p2?120:175) === 0) bossFan(b, p2?8:5);
      if(b.t % (p2?215:305) === 70) bossSpawn(b);
      if(b.t % (p2?200:275) === 140){ b.mode = 'slam'; b.modeT = 44; bossSlam(b); }
    }
  } else if(b.type === 'core'){
    if(b.t % (p2?95:140) === 0) bossFan(b, p2?7:5);
    if(p2 && b.t % 240 === 120) bossRing(b, 12);
    if(b.t % 320 === 200) bossSpawn(b);
    if(b.t % (p2?300:430) === 90) bossBeam(b);
  } else if(b.type === 'hive'){
    if(b.t % (p2?85:120) === 0) bossAcid(b, p2?4:3);
    if(b.t % 235 === 80) bossSpawn(b);
    if(p2 && b.t % 280 === 190) bossRing(b, 10);
    if(b.t % 380 === 250) bossMissiles(b, 2);
  } else {
    if(b.t % (p2?100:145) === 0) bossFan(b, p2?7:5);
    if(b.t % (p2?190:275) === 60) bossMissiles(b, p2?3:2);
    if(b.t % (p2?245:345) === 150) bossBeam(b);
    if(b.t % 330 === 220) bossSpawn(b);
  }

  if(player.inv <= 0 && overlap(player, {x:b.x+14,y:b.y+18,w:b.w-28,h:b.h-18})) hurtPlayer(34, b.x+b.w/2);
  if(b.hp <= 0) bossDie();
}

/* ============================================================
   16. 障碍 / 掉落 / 镜头 / 出口
   ============================================================ */
function updateHazards(){
  for(var i=hazards.length-1;i>=0;i--){
    var hz = hazards[i];
    if(hz.kind === 'crusher'){
      hz.y += hz.dir*hz.speed;
      if(hz.y > hz.top+hz.travel){
        hz.y = hz.top+hz.travel; hz.dir = -1; shake = Math.max(shake,5);
        for(var c=0;c<6;c++){
          particles.push({x:hz.x+rand(0,hz.w),y:hz.y+hz.h,vx:rand(-2.4,2.4),vy:rand(-1.4,-0.2),life:rand(10,26),max:26,s:rand(2,5),color:'#738aa0',kind:'smoke'});
        }
      }
      if(hz.y < hz.top){ hz.y = hz.top; hz.dir = 1; }
      if(player.inv <= 0 && overlap(player,{x:hz.x-4,y:hz.y,w:hz.w+8,h:hz.h})) hurtPlayer(26, hz.x+hz.w/2);
    } else if(hz.kind === 'laser'){
      hz.t = (hz.t+1)%200;
      hz.on = (hz.t >= 100 && hz.t < 160);
      hz.warn = (hz.t >= 78 && hz.t < 100);
      if(hz.on && player.inv <= 0 && overlap(player,{x:hz.x-5,y:hz.y,w:hz.w+10,h:hz.h})) hurtPlayer(20, hz.x);
    } else if(hz.kind === 'spike'){
      if(player.inv <= 0 && overlap(player,{x:hz.x,y:hz.y+6,w:hz.w,h:hz.h-6})) hurtPlayer(18, hz.x+hz.w/2);
    } else if(hz.kind === 'wave'){
      hz.x += hz.vx; hz.life--;
      if(player.inv <= 0 && overlap(player, hz)) hurtPlayer(18, hz.x);
      if(hz.life <= 0 || hz.x < -50 || hz.x > levelW+50) hazards.splice(i,1);
    }
  }
}

function updateItems(){
  for(var i=items.length-1;i>=0;i--){
    var it = items[i];
    it.t += 0.05;
    var bob = Math.sin(tick*0.06+it.t*2)*2.5;
    var pcx = player.x+player.w/2, pcy = player.y+player.h/2;
    var icx = it.x+it.w/2, icy = it.y+it.h/2+bob;
    var dmag = dist(pcx,pcy,icx,icy);
    if((dmag < 78 || (SET.autoPickup && it.type==='gear' && dmag < 280)) && dmag > 1){
      var pull = SET.autoPickup && it.type==='gear' ? 0.42 : 0.24;
      it.x += (pcx-icx)*pull;
      it.y += (pcy-(icy-bob))*pull;
    }
    if(!overlap(player,{x:it.x,y:it.y+bob,w:it.w,h:it.h})) continue;

    if(it.type === 'energy'){
      player.energy = Math.min(100, player.energy+14);
      score += 10; energyCollected++; SFX.pick();
    } else if(it.type === 'repair'){
      player.hp = Math.min(maxHp(), player.hp+30);
      SFX.pick(); toast('修复包：机体 +30');
    } else if(it.type === 'gear'){
      var g = it.gear || makeGear(levelIndex+1);
      run.inventory.push(g);
      quickGear = g.uid; quickGearT = 900;
      toast('获得 ' + RARITY[g.rarity].n + ' ' + g.name + ' · ' + gearDeltaShort(g) + ' · 按 F 装备');
      SFX.equip();
    } else if(it.type === 'weapon'){
      var pool = [], w;
      for(w=0;w<WEAPON_BASES.length;w++){
        if(WEAPON_BASES[w].dropLevel > 0 && WEAPON_BASES[w].dropLevel <= levelIndex+1){
          var owned = false;
          for(var q=0;q<run.weapons.length;q++) if(run.weapons[q].bid === w) owned = true;
          if(!owned) pool.push(w);
        }
      }
      if(pool.length){
        var pick = pool[Math.floor(Math.random()*pool.length)];
        addWeapon(makeWeapon(pick));
      } else {
        player.energy = Math.min(100, player.energy+30);
        score += 50;
        toast('武器箱：能量 +30');
      }
      SFX.equip();
    } else if(it.type === 'part'){
      var pk = PART_KINDS[it.part] || PART_KINDS.thruster;
      player.part = {kind:it.part, t:660};
      toast('临时零件 · ' + pk.n + '（' + pk.d + '，11s）');
      score += 80;
      SFX.equip();
      paSay('广播：零件临时授权。11 秒后自动回收。');
    }
    for(var k=0;k<10;k++){
      particles.push({x:it.x+it.w/2,y:it.y+it.h/2+bob,vx:rand(-2.6,2.6),vy:rand(-2.6,2.6),
        life:rand(8,20),max:20,s:rand(1.2,2.8),
        color:it.type==='energy'?'#7dfaff':(it.type==='weapon'?'#ffd166':(it.type==='part'?((PART_KINDS[it.part]||PART_KINDS.thruster).c):'#8bffb0')),kind:'spark'});
    }
    score += 5;
    items.splice(i,1);
  }
}

function updateTraps(){
  for(var i=0;i<traps.length;i++){
    var t = traps[i];
    t.t++;
    if(t.armed > 0){
      t.armed--;
      if(t.armed === 0) slamTrap(t);
    }
  }
}
function triggerTrap(t){
  if(!t || t.dead) return false;
  t.dead = true; t.hp = 0; t.phase = 30;
  if(t.kind === 'barrel'){
    explode(t.x, GY-30, 118, 30, '#ffb347');
    if(dist(player.x+player.w/2, player.y+player.h/2, t.x, GY-30) < 100) hurtPlayer(18, t.x);
    score += 180;
    toast('燃料桶引爆 · 场景处决');
  } else if(t.kind === 'valve'){
    for(var i=0;i<enemies.length;i++){
      var e = enemies[i];
      if(e.hp > 0 && Math.abs(e.x+e.w/2-t.x) < 72 && e.y+e.h > GY-230) damageEnemy(e, 30);
    }
    for(var k=0;k<24;k++){
      particles.push({x:t.x+rand(-8,8), y:GY-rand(10,190), vx:rand(-2.6,2.6), vy:rand(-3.2,0.4),
        life:rand(12,28), max:28, s:rand(2,5), color:k%3?'#d8f4ff':'#8be9ff', kind:'smoke'});
    }
    if(Math.abs(player.x+player.w/2-t.x) < 58 && player.y+player.h > GY-190) hurtPlayer(12, t.x);
    score += 150;
    toast('蒸汽阀爆破 · 场景处决');
  } else {
    t.armed = 12;
    toast('吊装夹具解除 · 撤离！');
    score += 120;
  }
  SFX.boom();
  shake = Math.max(shake, 8);
  if(t.kind !== 'cable') paSay('广播：检测到设备损毁，费用记在入侵者账上。');
  return true;
}
function slamTrap(t){
  explode(t.x, GY-40, 92, 34, '#9fd8ff');
  for(var i=0;i<enemies.length;i++){
    var e = enemies[i];
    if(e.hp > 0 && Math.abs(e.x+e.w/2-t.x) < 74) damageEnemy(e, 34);
  }
  if(Math.abs(player.x+player.w/2-t.x) < 74 && player.y+player.h > GY-120) hurtPlayer(22, t.x);
  shake = Math.max(shake, 16);
  for(var k=0;k<18;k++){
    particles.push({x:t.x+rand(-12,12), y:GY-rand(0,80), vx:rand(-4,4), vy:rand(-4,1),
      life:rand(10,24), max:24, s:rand(2,4), color:'#cfe9ff', kind:'spark'});
  }
  score += 220;
  paSay('广播：夹具已释放。请勿站在夹具下方。');
}
function paSay(msg){
  if(!msg) return;
  paText = msg;
  paT = 210;
}
function updatePA(){
  if(paT > 0) paT--;
}
function drawPA(){
  if(paT <= 0 || !paText) return;
  var a = paT < 24 ? paT/24 : 1;
  var slide = clamp((210-paT)/16, 0, 1);
  ctx.save(); ctx.globalAlpha = a;
  ctx.font = '700 11px ' + FONT_UI;
  var shown = paText.length > 42 ? paText.slice(0,42) + '…' : paText;
  var tw = ctx.measureText(shown).width;
  var bw = Math.min(W-80, tw+70), bx = (W-bw)/2, by = -34 + slide*42;
  ctx.fillStyle = 'rgba(4,14,20,0.88)'; rrect(bx,by,bw,30,6); ctx.fill();
  ctx.strokeStyle = 'rgba(110,220,255,0.42)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = '#7dfaff'; ctx.beginPath(); ctx.arc(bx+15,by+15,3.2,0,TAU); ctx.fill();
  ctx.fillStyle = 'rgba(125,250,255,0.9)'; ctx.textAlign = 'left';
  ctx.fillText('PA', bx+24, by+19);
  ctx.save(); ctx.beginPath(); ctx.rect(bx+44,by+2,bw-50,26); ctx.clip();
  var tx = bx+46;
  var maxW = bw-56;
  if(tw > maxW) tx = bx+46 + maxW - ((tick*1.5) % (tw+maxW+24));
  ctx.fillStyle = 'rgba(225,245,255,0.92)';
  ctx.fillText(shown, tx, by+19);
  ctx.restore();
  ctx.restore();
}
function drawGearPrompt(){
  if(!quickGear || quickGearT <= 0) return;
  var g = currentQuickGear();
  if(!g){ quickGear = null; return; }
  var rar = RARITY[g.rarity] || RARITY[0];
  var tint = RAR_GEAR_COL[g.rarity] || '#eaf4ff';
  var txt = 'F 装备 · ' + rar.n + ' ' + g.name + ' · ' + gearDeltaShort(g);
  ctx.save();
  ctx.font = '700 10px ' + FONT_UI;
  var tw = ctx.measureText(txt).width;
  var bw = Math.min(W-80, tw+34), bx = (W-bw)/2, by = H-58;
  ctx.fillStyle = 'rgba(4,14,20,0.86)'; rrect(bx,by,bw,24,6); ctx.fill();
  ctx.strokeStyle = tint; ctx.globalAlpha = 0.55; ctx.stroke();
  ctx.globalAlpha = 1; ctx.fillStyle = tint; ctx.textAlign = 'center';
  ctx.fillText(txt, W/2, by+16);
  ctx.restore();
}
function updateCamera(){
  var target = clamp(player.x+player.w/2-W*0.42, 0, Math.max(0, levelW-W));
  cam.x += (target-cam.x)*0.12;
}
function checkExit(){
  if(!level || !player) return;
  if(level.type === 'boss'){
    if(!boss || !boss.dead) return;
    if(player.x+player.w/2 > exitX) levelClear();
    return;
  }
  if(enemies.length > 0) return;
  if(player.x+player.w/2 > exitX) levelClear();
}
function nearBench(){
  if(!player) return false;
  for(var i=0;i<benches.length;i++){
    if(Math.abs(player.x+player.w/2 - benches[i].x) < 80) return true;
  }
  return false;
}

/* ============================================================
   17. 关卡流程 / 存档
   ============================================================ */
function fillStats(id, extra){
  var el = document.getElementById(id);
  var html =
    '<div><span>用时</span><b>' + (elapsed/60).toFixed(1) + ' s</b></div>' +
    '<div><span>击破</span><b>' + kills + '</b></div>' +
    '<div><span>收集</span><b>' + energyCollected + '</b></div>' +
    '<div><span>本关得分</span><b>' + score + '</b></div>' +
    '<div><span>承受伤害</span><b>' + Math.round(levelDamage) + '</b></div>' +
    '<div><span>等级</span><b>Lv.' + run.lvl + '</b></div>';
  if(extra) html += extra;
  el.innerHTML = html;
}
function calcRank(){
  var hpRatio = player.hp/maxHp();
  var par = 65 + levelIndex*2;
  var time = elapsed/60;
  if(hpRatio >= 0.8 && time < par) return 'S';
  if(hpRatio >= 0.6 || time < par*1.3) return 'A';
  if(hpRatio >= 0.35) return 'B';
  return 'C';
}

function makeObjective(idx, def){
  if(def.type === 'boss'){
    return {type:'nohit', label:'零损伤击破', desc:'不承受任何伤害击破 Boss',
      need:1, have:0, done:false, failed:false, reward:800 + idx*70};
  }
  var type = ['kill','energy','combo','speed'][idx % 4];
  if(type === 'kill'){
    var need = Math.max(4, Math.round(enemies.length * 0.6));
    return {type:'kill', label:'清场', desc:'击破 ' + need + ' 个敌人',
      need:need, have:0, done:false, failed:false, reward:300 + idx*45};
  }
  if(type === 'energy'){
    var need2 = 12 + (idx % 5) * 2;
    return {type:'energy', label:'能量回收', desc:'收集 ' + need2 + ' 个能量球',
      need:need2, have:0, done:false, failed:false, reward:300 + idx*40};
  }
  if(type === 'combo'){
    return {type:'combo', label:'连击', desc:'打出 6 连击',
      need:6, have:0, done:false, failed:false, reward:350 + idx*45};
  }
  var sec = 70 + idx*3;
  return {type:'speed', label:'速通', desc:sec + ' 秒内抵达出口',
    need:sec, have:0, done:false, failed:false, reward:400 + idx*50};
}
function updateTouchUse(){
  if(!TOUCH.on) return;
  var el = document.getElementById('tUse');
  if(el){
    var playing = state === 'playing';
    var canShop = playing && nearShop();
    var canBench = playing && nearBench();
    var canEquip = playing && !!quickGear;
    var show = canShop || canBench || canEquip;
    el.style.display = show ? 'block' : 'none';
    if(show) el.classList.add('hot'); else el.classList.remove('hot');
    el.textContent = canEquip ? '装备' : (canShop ? '商店' : (canBench ? '合成' : '交互'));
  }
  updateTouchSkills();
}
function updateTouchSkills(){
  if(!TOUCH.on || !run) return;
  var host = document.getElementById('skillBtns');
  if(!host) return;
  var sig = (run.skillSlots || []).join(',');
  if(host.getAttribute('data-sig') === sig) return;
  host.setAttribute('data-sig', sig);
  for(var i=0;i<4;i++){
    var b = document.getElementById('tS' + i);
    if(!b) continue;
    var id = run.skillSlots ? run.skillSlots[i] : null;
    var def = id ? SKILL_DEFS[id] : null;
    if(def) b.classList.remove('empty'); else b.classList.add('empty');
    b.textContent = def ? (def.name.length > 2 ? def.name.slice(0,2) : def.name) : SKILL_TOUCH_LABELS[i];
  }
}
function updateObjective(){
  var o = level && level.objective;
  if(!o || o.done || o.failed || state !== 'playing') return;
  if(o.type === 'kill') o.have = Math.min(o.need, kills);
  else if(o.type === 'energy') o.have = Math.min(o.need, energyCollected);
  else if(o.type === 'combo') o.have = Math.min(o.need, maxCombo);
  else if(o.type === 'speed'){
    o.have = Math.min(o.need, elapsed/60);
    if(elapsed/60 > o.need){ o.failed = true; return; }
  } else if(o.type === 'nohit'){
    if(levelDamage > 0){ o.failed = true; return; }
  }
  if(o.type !== 'speed' && o.have >= o.need){
    o.done = true;
    toast('可选目标完成 · ' + o.label + ' +' + o.reward);
    SFX.equip();
  }
}
function objectiveHUDText(){
  var o = level && level.objective;
  if(!o) return '';
  if(o.done) return o.label + ' · 完成';
  if(o.failed) return o.label + ' · 失败';
  if(o.type === 'nohit') return o.label + ' · 保持无伤';
  if(o.type === 'speed') return o.label + ' · 剩余 ' + Math.max(0, Math.ceil(o.need - elapsed/60)) + 's';
  return o.label + ' · ' + Math.floor(o.have) + '/' + o.need;
}
function objectiveResultHTML(){
  var o = level && level.objective;
  if(!o) return '';
  var st = o.done ? ('完成 +' + o.reward) : (o.failed ? '失败' : '未完成');
  return '<div><span>可选目标</span><b>' + o.label + ' · ' + st + '</b></div>';
}
function recordDaily(cleared, total){
  if(!run || !run.daily || run.dailyRecorded) return;
  run.dailyRecorded = true;
  var key = run.daily;
  var prev = (dailyBest && dailyBest.date === key) ? dailyBest : null;
  var bestScore = Math.max(total, prev ? prev.score : 0);
  dailyBest = {date:key, score:bestScore, time:run.runTime, cleared: !!(cleared || (prev && prev.cleared))};
  writeDaily();
  profile.dailyDone++;
  writeProfile();
  checkAchievements();
  renderDailyBtn();
}
function renderDailyBtn(){
  var b = document.getElementById('dailyBtn');
  if(!b) return;
  var key = todayKey();
  var best = (dailyBest && dailyBest.date === key) ? dailyBest : null;
  b.textContent = best ? ('每日挑战 · 最佳 ' + best.score) : '每日挑战';
}
function startEndless(){
  if((save.unlocked||1) < 20 && !profile.endlessBest){
    toast('先用主线通关第 20 关解锁'); SFX.empty(); return;
  }
  startRun(4);
  run.endless = 1;
  scaleEndlessBoss();
  toast('无尽熔炉 · 第 1 波');
}
function scaleEndlessBoss(){
  if(!boss || !run.endless) return;
  var mul = 1 + 0.16 * (run.endless - 1);
  boss.maxHp = Math.round(boss.maxHp * mul);
  boss.hp = boss.maxHp;
  boss.title = boss.title + ' · 第 ' + run.endless + ' 波';
}
function startDaily(){
  diffKey = 'normal';
  syncDiffUI();
  startRun(0, todayKey());
  toast('每日挑战 · ' + todayKey() + ' · 关卡布局固定');
}
function renderStats(){
  var fav = '—', favN = 0;
  for(var k in profile.weaponKills){
    if(profile.weaponKills[k] > favN){ favN = profile.weaponKills[k]; fav = k; }
  }
  var rows = [
    ['累计击破', profile.kills],
    ['累计死亡', profile.deaths],
    ['通关次数', profile.clears],
    ['最快通关', profile.bestTime ? profile.bestTime.toFixed(1) + ' s' : '—'],
    ['融合次数', profile.fusions],
    ['最高连击', profile.maxCombo],
    ['累计废料', profile.scrapTotal],
    ['最常用武器', fav + (favN ? '（' + favN + ' 杀）' : '')]
  ];
  var body = document.getElementById('statsBody');
  body.innerHTML = rows.map(function(r){
    return '<div class="saveRow"><div class="t">' + r[0] + '</div><div class="d">' + r[1] + '</div></div>';
  }).join('');
  var got = 0;
  ACHS.forEach(function(a){ if(profile.ach[a.id]) got++; });
  document.getElementById('statsAch').textContent = got + '/' + ACHS.length + ' 已解锁';
  var ac = document.getElementById('achCount'); if(ac) ac.textContent = got + '/' + ACHS.length;
  var ach = document.getElementById('achBody');
  ach.innerHTML = ACHS.map(function(a){
    var on = !!profile.ach[a.id];
    return '<div class="saveRow" style="opacity:' + (on ? 1 : 0.5) + '">' +
      '<div class="t ' + (on ? '' : '') + '">' + (on ? '✔ ' : '· ') + a.n + '</div>' +
      '<div class="d">' + a.d + '</div></div>';
  }).join('');
}

/* ---------- 角色档案：直接用 Canvas 复用实机绘制 ---------- */
var codexIndex = 0;
var CODEX = [
  {id:'bolt7', n:'BOLT-7', en:'BOLT-7 · PLAYER UNIT', g:'主角', tag:'玩家机体', w:26, h:38, s:8.4, anchor:'center',
   desc:'被遗弃在废弃工厂深处的轻型战斗机器人。机体不算强，但能源核心足以支撑一次完整的突围。',
   kv:'生命 <b>100</b> · 二段跳 · 自动瞄准最近目标<br>初始武器 <i>脉冲枪 / 散射器 / 电磁炮</i>'},
  {id:'sentry', n:'哨兵', en:'SENTRY', g:'敌人', tag:'地面 · 多足', w:34, h:26, s:8, anchor:'center',
   desc:'工厂里最常见的巡逻单位，三条细长的机械腿让它在废料堆上也能快速爬行，通常成群出现。',
   kv:'基础生命 <b>3</b> · 接触伤害 <b>15</b><br>应对：两枪点掉，别让它贴住你'},
  {id:'drone', n:'无人机', en:'DRONE', tag:'空中 · 点射', g:'敌人', w:32, h:24, s:8.4, anchor:'center',
   desc:'悬浮在空中的轻型侦察机，靠两片旋翼维持高度，会停在玩家头顶附近慢慢点射。',
   kv:'基础生命 <b>2</b> · 点射伤害 <b>12</b><br>应对：跳起来打，子弹慢，容易躲'},
  {id:'turret', n:'炮台', en:'TURRET', tag:'固定 · 预判', g:'敌人', w:36, h:36, s:7.4, anchor:'bottom',
   desc:'固定在地面的自动炮台，三角底座保证射击稳定，炮管会预判移动方向后开火。',
   kv:'基础生命 <b>5</b> · 预判伤害 <b>14</b><br>应对：有掩体就卡视野，不要站桩'},
  {id:'bomber', n:'自爆机', en:'BOMBER', tag:'地面 · 自爆', g:'敌人', w:30, h:26, s:8.4, anchor:'center',
   desc:'球形自爆单位，核心持续过载发红，靠近后会直接引爆，爆炸范围比看上去更大。',
   kv:'基础生命 <b>2</b> · 自爆伤害 <b>18</b><br>应对：看到红闪立刻拉开，或远程点掉'},
  {id:'shield', n:'护盾兵', en:'SHIELD', tag:'地面 · 正面免疫', g:'敌人', w:36, h:42, s:7.4, anchor:'center',
   desc:'扛着能量盾的重装守卫，正面几乎免疫子弹，转身缓慢，是绕后与爆炸武器的练手对象。',
   kv:'基础生命 <b>7</b> · 接触伤害 <b>16</b><br>应对：绕后、跳过头顶，或用爆炸 / 火焰'},
  {id:'gunship', n:'炮艇', en:'GUNSHIP', tag:'空中 · 三连发', g:'敌人', w:64, h:34, s:7, anchor:'center',
   desc:'宽体武装飞行器，两侧旋翼提供升力，机首双炮会打出三连发压制地面。',
   kv:'基础生命 <b>9</b> · 三连伤害 <b>13</b><br>应对：横向移动躲连发，优先集火'},
  {id:'sniper', n:'狙击机', en:'SNIPER', tag:'地面 · 蓄力', g:'敌人', w:32, h:46, s:7.4, anchor:'center',
   desc:'瘦高的双足狙击机甲，蓄力时会拉出一条瞄准线，命中伤害是所有普通单位里最高的。',
   kv:'基础生命 <b>6</b> · 蓄力伤害 <b>22</b><br>应对：瞄准线出现时侧移，别原地不动'},
  {id:'spitter', n:'酸液虫', en:'SPITTER', tag:'地面 · 抛射', g:'敌人', w:36, h:30, s:7.4, anchor:'center',
   desc:'绿色酸液甲虫，背部的酸液囊持续发亮，会把酸液抛到玩家脚下，落点有地面提示。',
   kv:'基础生命 <b>5</b> · 抛射伤害 <b>16</b><br>应对：看落点提示，别站在原地'},
  {id:'orbiter', n:'环绕机', en:'ORBITER', tag:'空中 · 绕圈', g:'敌人', w:26, h:26, s:8.6, anchor:'center',
   desc:'紫色核心的环形攻击机，会绕着玩家转圈点射，环形轨道让它的轮廓很难被忽略。',
   kv:'基础生命 <b>4</b> · 点射伤害 <b>12</b><br>应对：用散射器或环形弹幕武器'},
  {id:'boss-press', boss:'press', n:'TITAN-PRESS', en:'TITAN-PRESS · 破碎机', g:'Boss', tag:'第 5 关', w:150, h:172, s:2.5, anchor:'bottom',
   desc:'巨型履带式工业破碎机，液压冲压头是它最危险的部位。体型大、移动慢，侧后方是最安全的输出位。',
   kv:'基础生命 <b>90 × 3.0</b><br>扇形三连弹幕 · 召唤哨兵 · 砸地冲击波（跳起来躲）'},
  {id:'boss-core', boss:'core', n:'FORGE-CORE', en:'FORGE-CORE · 核心熔炉', g:'Boss', tag:'第 10 关', w:148, h:168, s:2.4, anchor:'center',
   desc:'悬浮在熔炉车间的巨型核心，外圈装甲不断旋转，环形弹幕会留出缺口，半血后节奏明显加快。',
   kv:'基础生命 <b>150 × 3.0</b><br>扇形 + 环形弹幕 · 召唤无人机 · 冲击波'},
  {id:'boss-hive', boss:'hive', n:'THE HIVE', en:'THE HIVE · 蜂巢母体', g:'Boss', tag:'第 15 关', w:150, h:140, s:2.4, anchor:'center',
   desc:'悬浮的蜂巢状母体，六边形巢体里储存着酸液与卵囊，本体悬空，近战武器够不到。',
   kv:'基础生命 <b>190 × 3.0</b><br>酸液抛射 · 召唤炮艇 · 二阶段环形弹幕'},
  {id:'boss-warden', boss:'warden', n:'THE WARDEN', en:'THE WARDEN · 熔炉守卫者', g:'Boss', tag:'第 20 关', w:170, h:190, s:2.2, anchor:'bottom',
   desc:'熔炉王座的最终守卫，多层重甲与肩部导弹舱构成完整火力体系，是一场消耗战。',
   kv:'基础生命 <b>300 × 3.0</b><br>追踪导弹 · 蓄力贯穿光束（红线预警） · 召唤护盾兵'}
];

function codexEntry(){
  var i = Math.max(0, Math.min(codexIndex, CODEX.length - 1));
  return CODEX[i];
}

function codexEnemy(it){
  var e = {type:it.id, x:-it.w/2, y:-it.h/2, w:it.w, h:it.h, flash:0, hp:1, maxHp:1,
    t:codexClock*0.9, anim:codexClock*0.15, aim:-0.32, dir:1, charge:0, elite:false,
    blink:0, burst:0, cd:60, angle:0.6, open:1, shield:1, armed:0, barrel:0, core:1, walk:0};
  if(it.anchor === 'bottom'){ e.y = -it.h; e.aim = -0.42; }
  if(it.id === 'sentry'){ e.anim = codexClock*0.18; }
  if(it.id === 'sniper'){ e.charge = 0.55; }
  if(it.id === 'spitter'){ e.open = 1.4; }
  if(it.id === 'orbiter'){ e.angle = codexClock*0.14; }
  if(it.id === 'turret'){ e.aim = -0.52; }
  if(it.id === 'gunship'){ e.burst = 6; }
  return e;
}

function codexBoss(it){
  var b = {type:it.boss, x:-it.w/2, y:0, w:it.w, h:it.h, flash:0, dead:false, active:true,
    mode:'idle', modeT:0, press:0, anim:codexClock*0.07, t:codexClock*0.9, vx:0, vy:0,
    hp:10, maxHp:10, baseY:0, minX:-9999, maxX:9999, speedMul:1};
  if(it.anchor === 'bottom') b.y = -it.h;
  else if(it.boss === 'hive') b.y = -it.h*0.46;
  else b.y = -it.h/2;
  b.baseY = b.y;
  if(it.boss === 'press') b.press = Math.sin(codexClock*0.05)*5;
  return b;
}

var codexClock = 0, codexRAF = 0;

/* 舞台：档案底 + 背光 + 地面接触影 + 浮尘 */
function codexBacklight(c2, CW, CH, rgb, y, amp){
  c2.save();
  c2.globalCompositeOperation = 'lighter';
  var g = c2.createRadialGradient(CW/2, y, 8, CW/2, y, CW*0.5);
  g.addColorStop(0, 'rgba(' + rgb + ',' + (0.20*amp).toFixed(3) + ')');
  g.addColorStop(0.42, 'rgba(' + rgb + ',' + (0.09*amp).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(' + rgb + ',0)');
  c2.fillStyle = g;
  c2.fillRect(0, 0, CW, CH);
  c2.restore();
}
function codexContact(c2, CW, CH, floorY, wRatio, alpha){
  var rx = CW * wRatio, ry = CH * 0.045;
  var g = c2.createRadialGradient(CW/2, floorY, 2, CW/2, floorY, rx);
  g.addColorStop(0, 'rgba(0,0,0,' + (0.62*alpha).toFixed(3) + ')');
  g.addColorStop(0.55, 'rgba(0,0,0,' + (0.24*alpha).toFixed(3) + ')');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  c2.save();
  c2.fillStyle = g;
  c2.beginPath(); c2.ellipse(CW/2, floorY, rx, ry, 0, 0, TAU); c2.fill();
  c2.restore();
}
function codexDust(c2, CW, CH, seed){
  var rnd = mulberry32(seed);
  c2.save();
  c2.globalCompositeOperation = 'lighter';
  for(var i=0;i<28;i++){
    var bx = rnd()*CW, by = rnd()*CH, ph = rnd()*TAU, sp = 0.35 + rnd()*0.9;
    var x = bx + Math.sin(codexClock*sp + ph)*11;
    var y = by - ((codexClock*5*sp + ph*8) % (CH*0.55));
    if(y < 0) y += CH*0.55;
    c2.fillStyle = 'rgba(150,225,255,' + (0.05 + rnd()*0.10).toFixed(3) + ')';
    c2.beginPath(); c2.arc(x, y, 0.6 + rnd()*1.2, 0, TAU); c2.fill();
  }
  c2.restore();
}

function drawCodexFigure(cvId){
  var cv = document.getElementById(cvId || 'gdCanvas');
  if(!cv || !cv.getContext) return;
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  var cw = cv.clientWidth || 0, chh = cv.clientHeight || 0;
  if(cw > 60 && chh > 60){
    var iw = Math.round(cw * dpr), ih = Math.round(chh * dpr);
    if(cv.width !== iw || cv.height !== ih){ cv.width = iw; cv.height = ih; }
  }
  var c2 = cv.getContext('2d'), CW = cv.width, CH = cv.height;
  c2.setTransform(1,0,0,1,0,0);
  c2.clearRect(0,0,CW,CH);

  var it = codexEntry();
  var isHero = it.id === 'bolt7';
  var tint = it.g === 'Boss' ? '255,146,72' : (isHero ? '96,224,255' : '120,200,240');
  var floorY = CH * 0.855;

  /* 档案底 */
  var base = c2.createLinearGradient(0,0,0,CH);
  base.addColorStop(0,'rgba(7,20,31,0.97)');
  base.addColorStop(0.58,'rgba(4,12,19,0.97)');
  base.addColorStop(1,'rgba(2,6,10,0.99)');
  c2.fillStyle = base; c2.fillRect(0,0,CW,CH);
  c2.strokeStyle = 'rgba(80,180,220,0.07)'; c2.lineWidth = 1;
  for(var gx=0; gx<CW; gx+=32){ c2.beginPath(); c2.moveTo(gx,0); c2.lineTo(gx,CH); c2.stroke(); }
  for(var gy=0; gy<CH; gy+=32){ c2.beginPath(); c2.moveTo(0,gy); c2.lineTo(CW,gy); c2.stroke(); }

  /* 背光 + 地面 */
  codexBacklight(c2, CW, CH, tint, CH*0.48, 1);
  c2.strokeStyle = 'rgba(90,220,255,0.16)'; c2.lineWidth = 1.4;
  c2.beginPath(); c2.moveTo(CW*0.06, floorY + 2); c2.lineTo(CW*0.94, floorY + 2); c2.stroke();
  c2.strokeStyle = 'rgba(90,220,255,0.30)'; c2.lineWidth = 2.4;
  c2.beginPath(); c2.ellipse(CW/2, floorY, CW*0.25, CH*0.045, 0, 0, TAU); c2.stroke();
  c2.strokeStyle = 'rgba(90,220,255,0.12)'; c2.lineWidth = 1;
  c2.beginPath(); c2.ellipse(CW/2, floorY, CW*0.31, CH*0.06, 0, 0, TAU); c2.stroke();

  /* 单位 */
  var effH = it.h * (isHero ? 1.4 : (it.boss ? 1.06 : 1.04));
  var sc = Math.min(CH*0.56/effH, CW*0.50/it.w);
  sc = Math.min(sc, it.boss ? 3.4 : 9.6);
  var grounded = it.anchor === 'bottom' || isHero;
  var bLocal = isHero ? 19 : (it.anchor === 'bottom' ? 0 : it.h/2);
  var ay = grounded ? floorY - bLocal*sc : CH*0.52;
  codexContact(c2, CW, CH, floorY, it.boss ? 0.30 : 0.24, grounded ? 1 : 0.45);
  codexDust(c2, CW, CH, 1337 + codexIndex*97);

  var savedCtx = ctx, savedPlayer = player, savedParticles = particles;
  var savedMouse = {x:mouse.x, y:mouse.y, active:mouse.active};
  var savedTick = tick;
  var savedTouchOn = (typeof TOUCH !== 'undefined') ? TOUCH.on : null;
  var savedTouchAim = (typeof TOUCH !== 'undefined') ? TOUCH.aimActive : null;
  ctx = c2; particles = []; tick = codexClock;
  if(typeof TOUCH !== 'undefined'){ TOUCH.on = false; TOUCH.aimActive = false; }

  c2.save();
  c2.translate(CW/2, ay);
  c2.scale(sc, sc);
  try{
    if(isHero){
      player = {x:-13, y:-19, w:26, h:38, vx:0, vy:0, onGround:true, onPlatform:false, drop:0,
        coyote:0, jumps:0, face:1, hp:100, maxHp:100, energy:100,
        weapon:(run && run.weapons && run.weapons[0]) ? run.weapons[0].uid : 0,
        cd:0, muzzle:0, inv:0, anim:0, recoilT:0, part:null};
      /* 武器略下压，露出胸口核心 */
      mouse.active = true;
      mouse.x = 300 - cam.x;
      mouse.y = 96;
      drawPlayer();
    } else if(it.boss){
      var b = codexBoss(it);
      if(it.boss === 'press') drawBossPress(b);
      else if(it.boss === 'core') drawBossCore(b);
      else if(it.boss === 'hive') drawBossHive(b);
      else drawBossWarden(b);
    } else {
      var e = codexEnemy(it);
      if(it.id === 'sentry') drawSentry(e);
      else if(it.id === 'drone') drawDrone(e);
      else if(it.id === 'turret') drawTurret(e);
      else if(it.id === 'bomber') drawBomber(e);
      else if(it.id === 'shield') drawShield(e);
      else if(it.id === 'gunship') drawGunship(e);
      else if(it.id === 'sniper') drawSniper(e);
      else if(it.id === 'spitter') drawSpitter(e);
      else drawOrbiter(e);
    }
  } finally {
    c2.restore();
    ctx = savedCtx; player = savedPlayer; particles = savedParticles;
    tick = savedTick;
    mouse.x = savedMouse.x; mouse.y = savedMouse.y; mouse.active = savedMouse.active;
    if(typeof TOUCH !== 'undefined'){ TOUCH.on = savedTouchOn; TOUCH.aimActive = savedTouchAim; }
  }

  /* 扫描线 + 上下渐隐 */
  c2.save();
  c2.globalAlpha = 0.09; c2.fillStyle = '#9ffcff';
  for(var sy=0; sy<CH; sy+=4){ c2.fillRect(0, sy, CW, 1); }
  c2.globalAlpha = 1;
  var vg = c2.createLinearGradient(0,0,0,CH);
  vg.addColorStop(0,'rgba(4,10,16,0.62)'); vg.addColorStop(0.20,'rgba(4,10,16,0)');
  vg.addColorStop(0.82,'rgba(4,10,16,0)'); vg.addColorStop(1,'rgba(4,10,16,0.72)');
  c2.fillStyle = vg; c2.fillRect(0,0,CW,CH);
  c2.restore();

  c2.fillStyle = 'rgba(140,190,215,0.55)';
  c2.font = '600 16px "Microsoft YaHei",sans-serif';
  c2.textAlign = 'left';
  c2.fillText(it.en, 22, CH - 22);
  c2.textAlign = 'right';
  c2.fillStyle = 'rgba(95,150,175,0.5)';
  c2.font = '600 14px "Microsoft YaHei",sans-serif';
  c2.fillText('ARCHIVE · ' + it.tag, CW - 22, CH - 22);
  c2.textAlign = 'left';
}

/* 实机视图循环：让灯、核心、旋翼与活塞动起来 */
function startCodexLoop(){
  if(codexRAF) return;
  var last = 0;
  function step(t){
    if(!galleryLive){ codexRAF = 0; return; }
    codexRAF = requestAnimationFrame(step);
    if(t - last < 32) return;
    last = t;
    codexClock += 0.075;
    drawCodexFigure('gdCanvas');
  }
  codexRAF = requestAnimationFrame(step);
}
function stopCodexLoop(){
  if(codexRAF){ cancelAnimationFrame(codexRAF); codexRAF = 0; }
}

var bossIntroTimer = 0;
function hideBossIntro(){
  var el = document.getElementById('bossIntro');
  if(el) el.classList.remove('show');
  clearTimeout(bossIntroTimer);
}
function showBossIntro(type){
  var el = document.getElementById('bossIntro');
  var img = document.getElementById('bossIntroImg');
  if(!el || !img) return;
  var rec = null;
  for(var i=0;i<CODEX.length;i++){ if(CODEX[i].boss === type){ rec = CODEX[i]; break; } }
  var pack = window.ART_PACK || {};
  img.src = pack['boss-' + type] || '';
  document.getElementById('bossIntroName').textContent = rec ? rec.n : String(type).toUpperCase();
  document.getElementById('bossIntroLine').textContent = rec ? (rec.tag + ' · ' + rec.en) : '';
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(bossIntroTimer);
  bossIntroTimer = setTimeout(hideBossIntro, 2500);
}
document.getElementById('bossIntro').addEventListener('pointerdown', function(e){
  e.preventDefault();
  hideBossIntro();
});

var galleryFilter = 'all';

function galleryList(){
  var out = [];
  for(var i=0;i<CODEX.length;i++){
    if(galleryFilter === 'all' || CODEX[i].g === galleryFilter) out.push(CODEX[i]);
  }
  return out;
}

function renderGallery(){
  var grid = document.getElementById('gGrid');
  if(!grid) return;
  clearNode(grid);
  var pack = window.ART_PACK || {};
  var lastG = '';
  var list = galleryList();
  for(var i=0;i<list.length;i++){
    (function(it){
      var idx = CODEX.indexOf(it) + 1;
      var card = document.createElement('button');
      card.className = 'gCard' + (it.g === '主角' ? ' heroCard' : '') + (it.g === 'Boss' ? ' bossCard' : '');
      var box = document.createElement('span');
      box.className = 'gArt';
      var img = document.createElement('img');
      img.src = pack[it.id] || '';
      img.alt = it.n;
      box.appendChild(img);
      var num = document.createElement('span');
      num.className = 'gIdx';
      num.textContent = (idx<10?'0':'') + idx;
      var nm = document.createElement('b');
      nm.textContent = it.n;
      var sm = document.createElement('small');
      sm.textContent = it.tag;
      card.appendChild(box); card.appendChild(num); card.appendChild(nm); card.appendChild(sm);
      card.addEventListener('click', function(){ openGalleryViewer(it); });
      grid.appendChild(card);
    })(list[i]);
  }
  var ids = [['gTabAll','all'],['gTabHero','主角'],['gTabEnemy','敌人'],['gTabBoss','Boss']];
  for(var t=0;t<ids.length;t++){
    var b = document.getElementById(ids[t][0]);
    if(b) b.classList.toggle('on', ids[t][1] === galleryFilter);
  }
  var c = document.getElementById('gCount');
  if(c) c.textContent = list.length + ' 个单位 · 立绘 / 实机 / 档案';
}

var galleryIndex = 0;
var galleryLive = false;

function galleryInfoHTML(it){
  var idx = CODEX.indexOf(it) + 1;
  return '<div class="gdHead"><h3>' + it.n + '</h3><span class="gdNo">No.' + (idx<10?'0':'') + idx + '</span></div>' +
    '<div class="en">' + it.en + '</div>' +
    '<div class="tags"><span class="codexTag">' + it.g + '</span><span class="codexTag">' + it.tag + '</span></div>' +
    '<div class="gdSec"><span>单位档案</span></div>' +
    '<div class="codexDesc">' + it.desc + '</div>' +
    '<div class="gdSec"><span>战斗数据</span></div>' +
    '<div class="codexKv">' + it.kv + '</div>';
}

function openGalleryViewer(it){
  var v = document.getElementById('gViewer');
  var img = document.getElementById('gViewerImg');
  if(!v || !img || !it) return;
  galleryIndex = Math.max(0, CODEX.indexOf(it));
  codexIndex = galleryIndex;
  img.src = (window.ART_PACK || {})[it.id] || '';
  var info = document.getElementById('gViewerInfo');
  if(info) info.innerHTML = galleryInfoHTML(it);
  var nm = document.getElementById('gdName');
  if(nm) nm.textContent = it.n + ' · ' + it.g;
  var list = galleryList();
  var pos = list.indexOf(it);
  var ix = document.getElementById('gdIdx');
  if(ix) ix.textContent = (pos<0?1:pos+1) + ' / ' + list.length;
  v.classList.add('on');
  setGalleryLive(false);
}

function setGalleryLive(on){
  galleryLive = !!on;
  var v = document.getElementById('gViewer');
  var cv = document.getElementById('gdCanvas');
  if(!v || !cv) return;
  v.classList.toggle('live', galleryLive);
  if(galleryLive){
    codexIndex = galleryIndex;
    drawCodexFigure('gdCanvas');
    startCodexLoop();
  } else {
    stopCodexLoop();
  }
  var ab = document.getElementById('gdArtBtn');
  var lb = document.getElementById('gdLiveBtn');
  if(ab) ab.classList.toggle('on', !galleryLive);
  if(lb) lb.classList.toggle('on', galleryLive);
}

function stepGallery(dir){
  var list = galleryList();
  if(!list.length) return;
  var i = list.indexOf(CODEX[galleryIndex]);
  if(i < 0) i = 0;
  i = (i + dir + list.length) % list.length;
  openGalleryViewer(list[i]);
}

function closeGalleryViewer(){
  var v = document.getElementById('gViewer');
  if(v) v.classList.remove('on');
  stopCodexLoop();
}

function celebrateVictory(){
  var host = document.getElementById('victoryBurst');
  if(!host) return;
  var colors = ['#7dfaff','#ffd166','#ff8a3d','#c58bff','#7dffb0','#ffffff'];
  var html = '';
  for(var i=0;i<44;i++){
    var left = rand(0,100);
    var delay = rand(0,900);
    var dur = rand(2200,4200);
    var col = colors[i%colors.length];
    var size = rand(6,12);
    html += '<i style="left:' + left.toFixed(1) + '%;animation-delay:' + delay.toFixed(0) +
      'ms;animation-duration:' + dur.toFixed(0) + 'ms;background:' + col + ';width:' + size.toFixed(0) +
      'px;height:' + (size*0.6).toFixed(0) + 'px"></i>';
  }
  host.innerHTML = html;
}
function levelClear(){
  if(state !== 'playing') return;
  state = 'clear';
  addScrap(20 + levelIndex*2);
  var objc = level.objective;
  if(objc && !objc.done && !objc.failed && objc.type === 'speed'){
    if(elapsed/60 <= objc.need) objc.done = true; else objc.failed = true;
  }
  if(objc && objc.done && !objc.awarded){
    objc.awarded = true;
    score += objc.reward;
  }
  run.hp = player.hp;
  run.energy = player.energy;
  run.runScore += score;
  run.runTime += elapsed/60;
  if(levelDamage === 0) profile.noHitClears = (profile.noHitClears||0) + 1;
  checkAchievements();
  if(!run.daily && !run.endless){
    save.unlocked = Math.max(save.unlocked, Math.min(20, levelIndex+2));
    var key = 'l'+(levelIndex+1);
    if(!save.best[key] || score > save.best[key]) save.best[key] = score;
    writeSave();
  }
  player.hp = Math.min(maxHp(), player.hp + 25);
  run.hp = player.hp;

  if(run.endless){
    profile.endlessBest = Math.max(profile.endlessBest || 0, run.endless);
    writeProfile();
    run.endless++;
    var nextIdx = [4,9,14,19][(run.endless-1) % 4];
    loadLevel(nextIdx);
    scaleEndlessBoss();
    toast('无尽熔炉 · 第 ' + run.endless + ' 波');
    return;
  }

  if(levelIndex >= LEVEL_DEFS.length-1){
    state = 'victory';
    showScreen('victory');
    try{
      if(run.daily){
        recordDaily(true, run.runScore);
      } else {
        profile.clears++;
        if(diffKey === 'hard') profile.hardClears++;
        if(!profile.bestTime || run.runTime < profile.bestTime) profile.bestTime = run.runTime;
        writeProfile();
        checkAchievements();
      }
      document.getElementById('victoryStats').innerHTML =
        '<div><span>总得分</span><b>' + run.runScore + '</b></div>' +
        '<div><span>总用时</span><b>' + run.runTime.toFixed(1) + ' s</b></div>' +
        '<div><span>等级</span><b>Lv.' + run.lvl + '</b></div>' +
        '<div><span>武器 / 装备</span><b>' + run.weapons.length + ' / ' + run.inventory.length + '</b></div>';
      celebrateVictory();
    }catch(err){
      try{ console.error('[STEEL PULSE] victory ui error', err); }catch(e2){}
    }
    try{ SFX.win(); BGM.stop(); }catch(e3){}
    return;
  }

  showScreen('clear');
  try{
    var rank = calcRank();
    document.getElementById('clearEyebrow').textContent = 'STAGE ' + (levelIndex+1) + ' CLEAR';
    document.getElementById('clearName').textContent = LEVEL_DEFS[levelIndex].n + ' · ' + LEVEL_DEFS[levelIndex].s;
    document.getElementById('clearRank').textContent = rank;
    fillStats('clearStats', '<div><span>评级</span><b>' + rank + '</b></div>' + objectiveResultHTML());
  }catch(err){
    try{ console.error('[STEEL PULSE] clear ui error', err); }catch(e2){}
  }
  try{ SFX.win(); }catch(e3){}
}

function loadLevel(idx){
  hideBossIntro();
  buildLevel(idx);
  run.levelIndex = idx;
  quickGear = null; quickGearT = 0;
  player = makePlayer();
  player.weapon = run.weapons[clamp(run.weaponIdx,0,run.weapons.length-1)].uid;
  cam = {x:0};
  tick = 0; elapsed = 0; shake = 0; deathT = 0; winT = 0; flashScreen = 0; hitstop = 0;
  bossGateT = 0;
  score = 0; kills = 0; energyCollected = 0; levelDamage = 0; combo = 0; comboT = 0; maxCombo = 0;
  jumpBuffer = 0; jumpHeld = false;
  toastText = ''; toastT = 0;
  state = 'playing';
  showScreen(null);
  if(canvas && canvas.setAttribute){
    canvas.setAttribute('tabindex','0');
    try{ canvas.focus({preventScroll:true}); }catch(err){ try{ canvas.focus(); }catch(e2){} }
  }
  var eliteCount = 0;
  for(var ei=0; ei<enemies.length; ei++) if(enemies[ei].elite) eliteCount++;
  toast('第 ' + (idx+1) + ' 关 · ' + LEVEL_DEFS[idx].n + (eliteCount ? ' · 精英单位出现' : ''));
  paSay((['产线启动，清理入侵者。','欢迎来到 07 号工厂。','今日产量：零。请勿成为零。','广播：请勿在产线上奔跑。'][idx%4]));
  if(LEVEL_DEFS[idx].type === 'boss') showBossIntro(LEVEL_DEFS[idx].boss);
  BGM.play(LEVEL_DEFS[idx].theme);
  if(idx > 0 && !run.daily && !run.endless) saveSlot(0, true);
  render();
}

function startRun(idx, dailyKey){
  profile.runs++;
  writeProfile();
  run = {levelIndex:idx, hp:100, energy:100, score:0, runScore:0, runTime:0,
    weapons:[makeWeapon(0), makeWeapon(1), makeWeapon(2)], weaponIdx:0,
    gear:{hat:null,gloves:null,top:null,pants:null,boots:null}, inventory:[], scrap:0,
    skills:{jetpack:false, shield:false}, skillSlots:[null,null,null,null],
    daily:dailyKey || null,
    lvl:1, xp:0, points:0, attr:{hp:0,dmg:0,spd:0,rate:0,eng:0,jump:0}};
  run.hp = maxHp();
  // 已解锁的武器（按关卡进度补发）
  for(var i=0;i<WEAPON_BASES.length;i++){
    var d = WEAPON_BASES[i];
    if(d.dropLevel > 0 && d.dropLevel < idx+1){
      var has = false;
      for(var k=0;k<run.weapons.length;k++) if(run.weapons[k].bid === i) has = true;
      if(!has) run.weapons.push(makeWeapon(i));
    }
  }
  loadLevel(idx);
  SFX.resume();
}

function nextLevel(){
  if(levelIndex >= LEVEL_DEFS.length-1) return;
  run.hp = player.hp;
  run.energy = player.energy;
  loadLevel(levelIndex+1);
}
function retryLevel(fromDeath){
  var cp = 0;
  var late = levelIndex >= 10;
  if(fromDeath){ run.hp = Math.round(maxHp()*(late?1:0.6)); run.energy = 100; }
  else { run.hp = player ? player.hp : maxHp(); }
  loadLevel(levelIndex);
  if(cp && player){
    player.x = clamp(cp - 14, 40, levelW - 80);
    player.y = GY - player.h - 2;
    player.inv = Math.max(player.inv, late ? 120 : 60);
    cam.x = clamp(player.x - W*0.35, 0, Math.max(0, levelW - W));
    toast(late ? '已从本关起点重来 · 机体修复并短暂无敌' : '已从本关起点重来');
  }
  SFX.resume();
}
function quitToTitle(){
  state = 'title';
  activePanel = null;
  player = null;
  buildLevelGrid();
  showScreen('title');
  BGM.stop();
}
function renderPause(){
  var def = LEVEL_DEFS[clamp(levelIndex, 0, LEVEL_DEFS.length-1)] || {};
  var info = document.getElementById('pauseInfo');
  if(info) info.textContent = '第 ' + (levelIndex+1) + ' 关 · ' + (def.n || '未知区域') + ' · ' + D().n + '难度';
  var box = document.getElementById('pauseStats');
  if(!box || !run) return;
  var equipped = 0;
  GEAR_SLOTS.forEach(function(sd){ if(run.gear[sd.key]) equipped++; });
  var hp = player ? Math.max(0, Math.round(player.hp)) : Math.round(run.hp);
  var mhp = player ? Math.round(player.maxHp) : maxHp();
  box.innerHTML =
    '<div><span>机体耐久</span><b>' + hp + ' / ' + mhp + '</b></div>' +
    '<div><span>本次得分</span><b>' + Math.round(score) + '</b></div>' +
    '<div><span>武器</span><b>' + run.weapons.length + ' 把</b></div>' +
    '<div><span>装备</span><b>' + equipped + ' / 5</b></div>' +
    '<div><span>废料</span><b>' + Math.round(run.scrap||0) + '</b></div>' +
    '<div><span>等级</span><b>Lv.' + run.lvl + '</b></div>';
}
function togglePause(){
  if(state === 'playing'){ state='paused'; renderPause(); showScreen('pause'); }
  else if(state === 'paused' && !activePanel){ state='playing'; showScreen(null); SFX.resume(); }
}

/* ---------- 存档槽位 ---------- */
var SAVE_KEY = 'steelPulseSlotsV1';
function readSlots(){
  try{
    var raw = localStorage.getItem(SAVE_KEY);
    if(raw) return JSON.parse(raw);
  }catch(e){}
  return {};
}
function writeSlots(o){
  try{ localStorage.setItem(SAVE_KEY, JSON.stringify(o)); }catch(e){}
}
function serializeWeapon(w){
  return {uid:w.uid, bid:w.bid, name:w.name, short:w.short, color:w.color, base:w.base, shape:w.shape,
    cd:w.cd, cost:w.cost, dmg:w.dmg, speed:w.speed, r:w.r, pellets:w.pellets, pierce:w.pierce,
    mods:w.mods.slice(), lvl:w.lvl, fused:w.fused, mutation:w.mutation, fusCount:w.fusCount||0, evolved:!!w.evolved,
    evoTries:w.evoTries||0, perfect:!!w.perfect,
    archetype:w.archetype || null, tier:w.tier || null, nameSeed:w.nameSeed || 0};
}
function deserializeWeapon(o){
  var w = JSON.parse(JSON.stringify(o));
  w.mods = w.mods || [];
  w.fusCount = w.fusCount || 0;
  w.evolved = !!w.evolved;
  w.evoTries = w.evoTries || 0;
  w.perfect = !!w.perfect;
  if(!w.nameSeed) w.nameSeed = ((w.uid||1)*2654435761) >>> 0;
  if(w.uid > weaponUid) weaponUid = w.uid;
  return w;
}
function serializeGear(g){
  if(!g) return null;
  return {uid:g.uid, slot:g.slot, name:g.name, rarity:g.rarity, stats:g.stats, set:g.set||null};
}
function deserializeGear(o){
  if(!o) return null;
  if(o.uid > gearUid) gearUid = o.uid;
  return JSON.parse(JSON.stringify(o));
}
function snapshot(){
  return {
    v:3, at:Date.now(), level:levelIndex,
    hp:player ? player.hp : run.hp, energy:player ? player.energy : run.energy,
    px:player ? player.x : 80, py:player ? player.y : GY-38,
    score:score, runScore:run.runScore, runTime:run.runTime, scrap:run.scrap,
    skills:{jetpack:hasSkill('jetpack'), shield:hasSkill('shield')},
    skillSlots:(run.skillSlots||[]).slice(0,4),
    weapons:run.weapons.map(serializeWeapon), weaponIdx:run.weaponIdx,
    gear:{hat:serializeGear(run.gear.hat),gloves:serializeGear(run.gear.gloves),top:serializeGear(run.gear.top),
          pants:serializeGear(run.gear.pants),boots:serializeGear(run.gear.boots)},
    inventory:run.inventory.map(serializeGear),
    lvl:run.lvl, xp:run.xp, points:run.points, attr:{hp:run.attr.hp,dmg:run.attr.dmg,spd:run.attr.spd,
      rate:run.attr.rate,eng:run.attr.eng,jump:run.attr.jump},
    unlocked:save.unlocked
  };
}
function saveSlot(i, silent){
  var slots = readSlots();
  slots[i] = snapshot();
  writeSlots(slots);
  if(!silent){
    toast(i === 0 ? '已写入自动存档' : '已保存到存档 ' + i);
    SFX.equip();
  }
  if(i === 0 && !silent) renderSave();
}
function loadSlot(i){
  var slots = readSlots();
  var s = slots[i];
  if(!s) return;
  run.weapons = (s.weapons||[]).map(deserializeWeapon);
  if(!run.weapons.length) run.weapons = [makeWeapon(0)];
  run.weaponIdx = clamp(s.weaponIdx|0, 0, run.weapons.length-1);
  run.gear = {hat:deserializeGear(s.gear && s.gear.hat), gloves:deserializeGear(s.gear && s.gear.gloves),
    top:deserializeGear(s.gear && s.gear.top), pants:deserializeGear(s.gear && s.gear.pants),
    boots:deserializeGear(s.gear && s.gear.boots)};
  run.inventory = (s.inventory||[]).map(deserializeGear).filter(Boolean);
  run.lvl = s.lvl||1; run.xp = s.xp||0; run.points = s.points||0;
  run.attr = s.attr || {hp:0,dmg:0,spd:0,rate:0,eng:0,jump:0};
  run.runScore = s.runScore||0; run.runTime = s.runTime||0;
  run.scrap = s.scrap||0;
  run.skills = {jetpack: !!(s.skills && s.skills.jetpack), shield: !!(s.skills && s.skills.shield)};
  var _slots = (s.skillSlots && s.skillSlots.length >= 3) ? s.skillSlots.slice(0,4) : [null,null,null,null];
  while(_slots.length < 4) _slots.push(null);
  run.skillSlots = _slots;
  if(!s.skillSlots && run.skills.jetpack) run.skillSlots[3] = 'jetpack';
  if(run.skillSlots.indexOf('jetpack') < 0 && run.skills.jetpack){
    if(!run.skillSlots[3]) run.skillSlots[3] = 'jetpack';
    else { var _jf = run.skillSlots.indexOf(null); if(_jf >= 0) run.skillSlots[_jf] = 'jetpack'; }
  }
  if(s.unlocked) { save.unlocked = Math.max(save.unlocked, s.unlocked); writeSave(); }
  loadLevel(clamp(s.level|0,0,19));
  if(player){
    player.hp = clamp(s.hp||100, 1, maxHp());
    player.energy = clamp(s.energy||100, 0, 100);
    player.x = clamp(s.px||80, 0, levelW-40);
    player.y = clamp(s.py||GY-38, 0, GY-18);
    player.vy = 0;
  }
  run.hp = player.hp;
  score = s.score||0;
  activePanel = null;
  showScreen(null);
  state = 'playing';
  toast('已读取存档 ' + (i===0?'(自动)':i));
}
function deleteSlot(i){
  var slots = readSlots();
  delete slots[i];
  writeSlots(slots);
  renderSave();
}

/* ============================================================
   18. 面板
   ============================================================ */
function openPanel(name, from){
  if(name === 'save' && run && (run.daily || run.endless)){ toast('挑战模式不能存档'); return; }
  activePanel = name;
  panelFrom = from || 'pause';
  state = 'paused';
  if(name === 'char') renderChar();
  if(name === 'fusion'){ clearFusionFx(); renderFusion(); }
  if(name === 'shop') renderShop();
  if(name === 'save') renderSave();
  if(name === 'stats') renderStats();
  if(name === 'gallery') renderGallery();
  showScreen(name);
}
function closePanel(){
  if(activePanel === 'fusion') clearFusionFx();
  activePanel = null;
  if(panelFrom === 'game'){ state='playing'; showScreen(null); }
  else if(panelFrom === 'title'){ state='title'; showScreen('title'); }
  else { state='paused'; renderPause(); showScreen('pause'); }
}
function clearNode(n){ while(n.firstChild) n.removeChild(n.firstChild); }

var dockArtOn = false;
function dockStatHTML(){
  var rows = [
    ['机体上限', maxHp(), Math.min(1, maxHp()/220), '' + maxHp()],
    ['武器伤害', 'x' + dmgMul().toFixed(2), Math.min(1, dmgMul()/2.2), ''],
    ['移动速度', 'x' + spdMul().toFixed(2), Math.min(1, spdMul()/1.8), ''],
    ['射速', 'x' + rateMul().toFixed(2), Math.min(1, rateMul()/2.2), ''],
    ['能量回复', 'x' + engMul().toFixed(2), Math.min(1, engMul()/2.2), ''],
    ['跳跃力', 'x' + jumpMul().toFixed(2), Math.min(1, jumpMul()/1.7), '']
  ];
  var out = '';
  for(var i=0;i<rows.length;i++){
    out += '<div class="dstat"><span>' + rows[i][0] + '</span>' +
      '<i><b style="width:' + Math.round(rows[i][2]*100) + '%"></b></i>' +
      '<em>' + rows[i][1] + '</em></div>';
  }
  return out;
}
function renderSkillBox(){
  var mid = document.querySelector('#charScreen .dockMid');
  if(!mid || !run) return;
  var box = document.getElementById('skillBox');
  if(!box){
    box = document.createElement('div');
    box.id = 'skillBox';
    box.className = 'skillBox';
    mid.appendChild(box);
  }
  var owned = [];
  for(var k in SKILL_DEFS){ if(hasSkill(k)) owned.push(k); }
  var h = '<div class="panelHead sub"><span>技能模块 · Z / X / C / Shift</span><span>' +
    owned.length + ' 个已装载</span></div><div class="skillRow">';
  for(var i=0;i<4;i++){
    var id = run.skillSlots[i];
    var def = id ? SKILL_DEFS[id] : null;
    var tgt = (skillSel && run.skillSlots[i] !== skillSel) ? ' target' : '';
    h += '<button type="button" class="skillSlot ' + (def ? 'on' : 'empty') + tgt + '" data-slot="' + i + '">' +
      '<b>' + SKILL_KEY_LABELS[i] + '</b><span>' + (def ? def.name : '空槽') + '</span></button>';
  }
  h += '</div><div class="skillOwn">';
  if(!owned.length){
    h += '<span class="wchipEmpty">尚未获得技能模块 · 第 5 关 Boss 必掉护盾，第 10 关 Boss 必掉喷气背包</span>';
  } else {
    owned.forEach(function(id){
      var on = run.skillSlots.indexOf(id) >= 0;
      var selCls = (skillSel === id ? ' sel' : '');
      h += '<button type="button" class="skillChip ' + (on ? 'on' : '') + selCls + '" data-skill="' + id + '">' +
        (on ? '✓ ' : '') + SKILL_DEFS[id].name + '</button>';
    });
  }
  h += '</div>';
  box.innerHTML = h;
  var chips = box.querySelectorAll('[data-skill]');
  for(var c=0;c<chips.length;c++){
    (function(btn){
      btn.addEventListener('click', function(){
        var id = btn.getAttribute('data-skill');
        skillSel = (skillSel === id) ? null : id;
        SFX.equip();
        renderChar();
        if(skillSel){ toast('已选中 ' + SKILL_DEFS[skillSel].name + ' · 点击 Z / X / C / Shift 槽位放置'); }
      });
    })(chips[c]);
  }
  var slots = box.querySelectorAll('[data-slot]');
  for(var s2=0;s2<slots.length;s2++){
    (function(btn){
      btn.addEventListener('click', function(){
        var i2 = parseInt(btn.getAttribute('data-slot'), 10);
        if(skillSel){
          var id = skillSel;
          var from = run.skillSlots.indexOf(id);
          var occupant = run.skillSlots[i2];
          if(from === i2){ skillSel = null; renderChar(); return; }
          if(from >= 0) run.skillSlots[from] = null;
          if(occupant && occupant !== id && from >= 0) run.skillSlots[from] = occupant;
          run.skillSlots[i2] = id;
          skillSel = null;
          SFX.equip();
          toast(SKILL_DEFS[id].name + ' → ' + SKILL_KEY_LABELS[i2] + ' 槽');
          renderChar();
        } else if(run.skillSlots[i2]){
          run.skillSlots[i2] = null; SFX.empty(); renderChar();
        }
      });
    })(slots[s2]);
  }
}

function renderChar(){
  renderSkillBox();
  document.getElementById('charPts').innerHTML =
    '<span class="lvlChip">Lv.<b>' + run.lvl + '</b></span>' +
    '<span class="ptChip">经验 ' + Math.floor(run.xp) + ' / ' + xpNext() + '</span>' +
    '<span class="ptChip">可用点数 <b class="pt">' + run.points + '</b></span>';
  var xpEl = document.getElementById('xpFill');
  if(xpEl) xpEl.style.width = clamp(Math.round(Math.floor(run.xp)/Math.max(1,xpNext())*100), 2, 100) + '%';
  document.getElementById('attrPts').innerHTML = '可用 <b class="pt">' + run.points + '</b> 点';

  var stats = document.getElementById('dockStats');
  stats.innerHTML = dockStatHTML();

  var slots = document.getElementById('equipSlots');
  clearNode(slots);
  GEAR_SLOTS.forEach(function(sd){
    var g = run.gear[sd.key];
    var d = document.createElement('div');
    d.className = 'gearSlot' + (g ? '' : ' empty');
    var rar = g ? RARITY[g.rarity] : null;
    var tint = g ? (RAR_GEAR_COL[g.rarity] || '#8a9cad') : '#2a4a60';
    d.innerHTML = '<div class="bar" style="background:' + tint + '"></div>' +
      '<small>' + sd.name + '</small>' +
      '<div class="nm ' + (rar?rar.cls:'') + '">' + (g ? g.name : '未装备') + '</div>' +
      '<div class="st">' + (g ? gearStatText(g) : '空槽位') + '</div>';
    if(g) d.addEventListener('click', function(){
      run.inventory.push(g);
      run.gear[sd.key] = null;
      if(player){ player.maxHp = maxHp(); player.hp = Math.min(player.hp, player.maxHp); }
      SFX.equip();
      renderChar();
    });
    slots.appendChild(d);
  });

  var body = document.getElementById('charBody');
  clearNode(body);
  ATTR_DEFS.forEach(function(def){
    var val = run.attr[def.key];
    var effect = def.key === 'hp' ? ('+' + (val*10))
      : def.key === 'dmg' ? ('+' + Math.round(val*6) + '%')
      : def.key === 'spd' ? ('+' + Math.round(val*2) + '%')
      : def.key === 'rate' ? ('+' + Math.round(val*4) + '%')
      : def.key === 'eng' ? ('+' + Math.round(val*8) + '%')
      : ('+' + Math.round(val*2) + '%');
    var row = document.createElement('div');
    row.className = 'attrRow';
    var barW = Math.min(100, Math.max(3, val*6));
    row.innerHTML = '<span title="' + def.per + '">' + def.name + '</span>' +
      '<div class="attrBar"><i style="width:' + barW + '%"></i></div>' +
      '<b>' + val + '</b><em>' + effect + '</em>';
    var btn = document.createElement('button');
    btn.textContent = '+';
    btn.disabled = run.points <= 0;
    btn.addEventListener('click', function(){ spendPoint(def.key); renderChar(); });
    row.appendChild(btn);
    body.appendChild(row);
  });

  var equipped = 0;
  GEAR_SLOTS.forEach(function(s){ if(run.gear[s.key]) equipped++; });
  var capText = '已装备 ' + equipped + '/5 · 背包 ' + run.inventory.length;
  var sm = setSummary();
  if(sm) capText += ' · 套装 ' + sm;
  document.getElementById('equipCap').textContent = capText;

  var wc = document.getElementById('weaponChips');
  if(wc){
    clearNode(wc);
    if(!run.weapons.length){ wc.innerHTML = '<span class="wchipEmpty">暂无武器</span>'; }
    else run.weapons.forEach(function(w){
      var chip = document.createElement('span');
      chip.className = 'wchipSmall' + (w.uid === player.weapon ? ' on' : '');
      chip.innerHTML = '<b style="color:' + (w.color||'#8fe6ff') + '">' + w.name + '</b><em>伤害 ' + Math.round(w.dmg) + '</em>';
      wc.appendChild(chip);
    });
  }
  var wcn = document.getElementById('weaponCount');
  if(wcn) wcn.textContent = run.weapons.length + ' 把';

  var inv = document.getElementById('equipBody');
  clearNode(inv);
  if(!run.inventory.length){
    var e = document.createElement('div');
    e.className = 'inv';
    e.textContent = '背包为空 · 击败精英与 Boss 可获得装备';
    inv.appendChild(e);
  } else {
    run.inventory.slice().forEach(function(g){
      inv.appendChild(gearCard(g, function(){
        equipGear(g);
        renderChar();
      }));
    });
  }
  var artEl = document.getElementById('dockArt');
  var stageEl = document.getElementById('dockStage');
  var artSrc = (window.ART_PACK || {}).bolt7 || '';
  dockArtOn = !!(artEl && artSrc);
  if(dockArtOn){
    if(artEl.getAttribute('src') !== artSrc) artEl.src = artSrc;
    if(stageEl) stageEl.classList.add('art');
  } else if(stageEl){
    stageEl.classList.remove('art');
  }
  if(!dockArtOn) drawDockMech();
}

function gearCompareText(g, old){
  if(!old) return '对比当前：空槽';
  var parts = [];
  GEAR_STATS.forEach(function(s){
    var dv = (g.stats[s.key]||0) - (old.stats[s.key]||0);
    if(Math.abs(dv) < 0.0001) return;
    if(s.key === 'hp') parts.push((dv>0?'+':'') + Math.round(dv) + ' 上限');
    else parts.push((dv>0?'+':'-') + Math.round(Math.abs(dv)*100) + '% ' + s.name);
  });
  return parts.length ? ('对比当前：' + parts.join(' / ')) : '对比当前：属性相同';
}
function gearSlotName(g){
  for(var i=0;i<GEAR_SLOTS.length;i++) if(GEAR_SLOTS[i].key === g.slot) return GEAR_SLOTS[i].name;
  return '装备';
}
function makeGearDrop(e, forceRarity){
  var g = makeGear(levelIndex+1, forceRarity);
  var it = {x:e.x+e.w/2-12, y:e.y+e.h/2-12, w:24, h:24, type:'gear', gear:g, t:0, spin:0};
  items.push(it);
  return it;
}
function currentQuickGear(){
  if(!quickGear) return null;
  for(var i=0;i<run.inventory.length;i++) if(run.inventory[i].uid === quickGear) return run.inventory[i];
  return null;
}
function tryQuickEquip(){
  var g = currentQuickGear();
  if(!g){ quickGear = null; quickGearT = 0; return false; }
  equipGear(g);
  quickGear = null; quickGearT = 0;
  toast('已装备 · ' + g.name);
  return true;
}
function gearPower(g){
  if(!g) return 0;
  var v = g.stats || {};
  return (v.hp||0)*0.1 + (v.dmg||0)*120 + (v.spd||0)*100 + (v.rate||0)*100 + (v.eng||0)*80 + (v.jump||0)*70;
}
function gearDeltaShort(g){
  var old = run.gear[g.slot];
  if(!old) return '空槽 · 可直接装备';
  var d = gearPower(g) - gearPower(old);
  return d > 0.001 ? '↑ 优于当前' : (d < -0.001 ? '↓ 不如当前' : '= 属性相近');
}
function equipGear(g, quiet){
  if(!g) return false;
  var old = run.gear[g.slot];
  var idx = run.inventory.indexOf(g);
  if(idx >= 0) run.inventory.splice(idx, 1);
  if(old && old !== g) run.inventory.push(old);
  run.gear[g.slot] = g;
  if(player){ player.maxHp = maxHp(); player.hp = Math.min(player.hp, player.maxHp); }
  if(!quiet){ SFX.equip(); toast('已装备 · ' + g.name); }
  return true;
}
function sellPrice(g){
  return Math.round((12 + g.rarity*12 + levelIndex*2) * (g.set ? 1.15 : 1));
}
function sellGear(g){
  var idx = run.inventory.indexOf(g);
  if(idx < 0) return false;
  var price = sellPrice(g);
  run.inventory.splice(idx, 1);
  run.scrap += price;
  SFX.equip();
  toast('已出售 · ' + g.name + ' · 废料 +' + price);
  renderChar();
  return true;
}
function sellJunkGear(){
  var sold = 0, gold = 0;
  for(var i=run.inventory.length-1;i>=0;i--){
    var g = run.inventory[i];
    if(g.rarity === 0){ gold += sellPrice(g); run.inventory.splice(i,1); sold++; }
  }
  if(!sold){ toast('背包里没有白装'); SFX.empty(); return; }
  run.scrap += gold;
  SFX.equip();
  toast('已出售 ' + sold + ' 件白装 · 废料 +' + gold);
  renderChar();
}
function gearCard(g, onClick, cls){
  var d = document.createElement('div');
  d.className = cls || 'inv';
  var rar = RARITY[g.rarity] || RARITY[0];
  var slotName = '';
  for(var i=0;i<GEAR_SLOTS.length;i++) if(GEAR_SLOTS[i].key === g.slot) slotName = GEAR_SLOTS[i].name;
  var setTxt = '';
  if(g.set && GEAR_SETS[g.set]){
    setTxt = '<div class="st" style="color:' + GEAR_SETS[g.set].c + '">套装 · ' + GEAR_SETS[g.set].n + '</div>';
  }
  var main = document.createElement('div');
  main.className = 'invMain';
  main.innerHTML = '<div class="nm ' + rar.cls + '">' + g.name + '</div>' +
    '<div class="st">' + slotName + ' · ' + rar.n + ' · ' + gearStatText(g) + '</div>' + setTxt +
    '<div class="st">' + gearCompareText(g, run.gear[g.slot]) + '</div>';
  d.appendChild(main);
  var sb = document.createElement('button');
  sb.className = 'sellBtn';
  sb.textContent = '售 ' + sellPrice(g);
  sb.addEventListener('click', function(ev){ ev.stopPropagation(); sellGear(g); });
  d.appendChild(sb);
  if(onClick) d.addEventListener('click', onClick);
  return d;
}

/* 装备面板已并入机库面板（renderChar） */

var fusionPick = [];
var fusionFx = null, fusionFxTimer = 0;
function clearFusionFx(){
  fusionFx = null;
  if(fusionFxTimer){ clearTimeout(fusionFxTimer); fusionFxTimer = 0; }
}
function setFusionFx(out, base){
  var tid = out.tier || (out.reverted ? 'catastrophe' : (out.unstable ? 'bad' : (out.premium ? 'good' : 'normal')));
  var kind = (tid === 'catastrophe' || tid === 'bad') ? 'bad' : (tid === 'legendary' ? 'legend' : (tid === 'good' ? 'gold' : 'ok'));
  var tagMap = {catastrophe:'共鸣崩解 · 退回原体', bad:'共鸣畸变 · 劣化', normal:'共鸣稳定', good:'共鸣精工 · 强化', legendary:'神铸 · 传说诞生'};
  fusionFx = {kind:kind, tag:(tagMap[tid] || '融合'), out:out, base:base || null, mode:'fusion', tier:tid};
  if(fusionFxTimer){ clearTimeout(fusionFxTimer); fusionFxTimer = 0; }
}
function setEvoFx(before, out, perfect){
  fusionFx = {kind: perfect ? 'legend' : 'ok', tag: perfect ? '完美觉醒 · 额外强化' : '武器觉醒成功',
    out: out, base: before, mode: 'evo', tier: perfect ? 'legendary' : 'good'};
  if(fusionFxTimer){ clearTimeout(fusionFxTimer); fusionFxTimer = 0; }
}
function setEvoFailFx(w){
  var snap = {dmg:w.dmg, cd:w.cd, cost:w.cost, dps:weaponDps(w), pellets:w.pellets, pierce:w.pierce};
  fusionFx = {kind:'bad', tag:'进化失败 · 共鸣未达成', out:w, base:snap, mode:'evo'};
  if(fusionFxTimer){ clearTimeout(fusionFxTimer); fusionFxTimer = 0; }
}
function fusionFxHTML(fx){
  var o = fx.out;
  var mods = (o.mods||[]).map(function(m){ return '<span class="modtag">' + (MOD_INFO[m]?MOD_INFO[m].n:m) + '</span>'; }).join('');
  var sparks = '';
  for(var i=0;i<12;i++){
    var a = i/12*Math.PI*2, d = 38 + (i%4)*10;
    sparks += '<i class="fxSpark" style="--dx:' + Math.round(Math.cos(a)*d) + 'px;--dy:' + Math.round(Math.sin(a)*d) +
      'px;animation-delay:' + (i*14) + 'ms"></i>';
  }
  return '<div class="fxCard ' + fx.kind + '">' + sparks +
    '<div class="fxTag">' + fx.tag + '</div>' +
    '<div class="fxName" style="color:' + (o.color||'#9ffcff') + '">' + o.name + '</div>' +
    '<div class="fxStats">伤害 ' + o.dmg + ' · 冷却 ' + o.cd + 'f · 耗能 ' + o.cost +
      ' · 弹丸 ' + o.pellets + ' · 穿透 ' + o.pierce + '</div>' +
    '<div class="fxMods">' + (mods || ('<span style="color:#6e99b2;font-size:12px">' + (fx.mode === 'evo' ? '本次未新增词条 · 属性见下方对比' : '无词条') + '</span>')) + '</div>' +
    cmpRowsHTML(fx.base, o, fx.kind) +
    '<div class="fxNote">' + (fx.mode === 'evo'
      ? (fx.kind === 'legend' ? '★ 完美觉醒 · 属性与词条全面强化' : '● 觉醒完成 · 属性与词条已更新')
      : tierNote(fx.tier || o.tier)) + '</div>' +
    '<div class="fxHint">' + (fx.mode === 'evo'
      ? '词条与属性见上方对比 · 卡片不会自动关闭'
      : (o.reverted ? '两把武器已消耗，返还其中一把的原体' : '新武器已放入武器库 · 当前 ' + run.weapons.length + '/10')) + '</div>' +
    '<button class="fxOk" type="button">已看清 · 继续</button>' +
    '</div>';
}
/* 合成前的“共鸣预兆”：给方向与区间，成品保持随机 */
function fusionOmenHTML(a,b){
  var dmgBase = (a.dmg + b.dmg)*0.55;
  var cdBase = Math.max(5,(a.cd + b.cd)*0.5);
  var costBase = Math.max(0,(a.cost + b.cost)*0.5);
  var pel = Math.max(1, Math.round(((a.pellets||1)+(b.pellets||1))/2));
  var pierce = Math.max(a.pierce||0, b.pierce||0);
  var dmgLo = Math.round(dmgBase*0.92*0.58*10)/10;
  var dmgHi = Math.round(dmgBase*1.24*1.34*1.28*10)/10;
  var cdLo = Math.round(cdBase*0.84*0.88*0.72*10)/10;
  var cdHi = Math.round(cdBase*1.14*1.38*10)/10;
  var costLo = Math.round(costBase*0.85*0.88*10)/10;
  var costHi = Math.round(costBase*1.12*1.28*10)/10;
  var dpsLo = Math.round(dmgLo*pel/(cdHi/60));
  var dpsHi = Math.round(dmgHi*(pel+3)/(cdLo/60));
  var mods = [];
  a.mods.concat(b.mods).forEach(function(m){ if(mods.indexOf(m) < 0) mods.push(m); });
  var modHtml = mods.slice(0,3).map(function(m){
    return '<span class="modtag">' + (MOD_INFO[m]?MOD_INFO[m].n:m) + '</span>';
  }).join('');
  return '<div class="omenScan"></div>' +
    '<div class="omenTitle">共鸣预兆<span>成品与好坏仍是随机</span></div>' +
    '<div class="probBar">' +
      '<i class="pRevert" style="width:5%"></i><i class="pBad" style="width:15%"></i>' +
      '<i class="pOk" style="width:44%"></i><i class="pGold" style="width:27%"></i>' +
      '<i class="pGold" style="width:9%;opacity:.72"></i></div>' +
    '<div class="probLegend">崩解 5% · 畸变 15% · 稳定 44% · 精工 27% · 神铸 9%</div>' +
    '<div class="omenGrid">' +
      '<div class="omenItem"><span>伤害</span><b>' + dmgLo + ' – ' + dmgHi + '</b></div>' +
      '<div class="omenItem"><span>冷却</span><b>' + cdLo + ' – ' + cdHi + 'f</b></div>' +
      '<div class="omenItem"><span>耗能</span><b>' + costLo + ' – ' + costHi + '</b></div>' +
      '<div class="omenItem"><span>DPS</span><b>' + dpsLo + ' – ' + dpsHi + '</b></div>' +
      '<div class="omenItem"><span>弹丸</span><b>' + pel + ' – ' + (pel+3) + '</b></div>' +
      '<div class="omenItem"><span>穿透</span><b>' + pierce + ' – ' + (pierce+2) + '</b></div>' +
    '</div>' +
    '<div class="omenMods">已确认继承：' + (modHtml || '<span style="color:#6e99b2">无</span>') +
      '<br>未知词条：<span class="qtag">?</span><span class="qtag">?</span>' +
      '<br>可能形态：' + candidateArchetypeLabels(a, b) + '（随机）</div>' +
    '<div class="omenHint">按下「合成」才会揭晓成品与手感差异。</div>';
}

/* 数值对比条 */
function cmpRowsHTML(base, out, kind){
  if(!base || !out) return '';
  var rows = [
    {n:'伤害', b:base.dmg, a:out.dmg, low:false},
    {n:'冷却', b:base.cd, a:out.cd, low:true},
    {n:'耗能', b:base.cost, a:out.cost, low:true},
    {n:'DPS', b:base.dps, a:weaponDps(out), low:false}
  ];
  var html = '<div class="fxCmp"><div class="cmpHead">数值对比<span>合成前均值 → 成品</span></div>';
  rows.forEach(function(r){
    var a = Math.round(r.a*10)/10, b = Math.round(r.b*10)/10;
    var up = a >= b;
    var good = r.low ? !up : up;
    var pct = b > 0 ? Math.round((a-b)/b*100) : 0;
    var max = Math.max(Math.abs(a), Math.abs(b)) || 1;
    var wb = clamp(Math.round(b/max*100), 0, 100);
    var wa = clamp(Math.round(a/max*100), 0, 100);
    html += '<div class="cmpRow ' + (good ? 'good' : 'bad') + '">' +
      '<span class="cmpL">' + r.n + '</span>' +
      '<span class="cmpB"><i class="cmpGhost" style="width:' + wb + '%"></i>' +
        '<i class="cmpFill" style="width:' + wa + '%"></i></span>' +
      '<span class="cmpV">' + b + ' → <b>' + a + '</b></span>' +
      '<span class="cmpD ' + (good ? 'up' : 'down') + '">' + (pct > 0 ? '+' : '') + pct + '%</span>' +
      '</div>';
  });
  return html + '</div>';
}

function renderFusion(){
  var list = document.getElementById('fusionList');
  clearNode(list);
  document.getElementById('fusionHint').textContent =
    '已选 ' + fusionPick.length + '/2 · 武器库 ' + run.weapons.length + '/10';
  run.weapons.forEach(function(w){
    var d = document.createElement('div');
    d.className = 'wchip' + (fusionPick.indexOf(w.uid) >= 0 ? ' sel' : '');
    var mods = w.mods.map(function(m){ return MOD_INFO[m] ? MOD_INFO[m].n : m; }).join('、');
    d.innerHTML = '<div class="nm" style="color:' + w.color + '">' + w.name + '</div>' +
      '<div class="st">伤害 ' + w.dmg + ' · 冷却 ' + w.cd + 'f · 耗能 ' + w.cost + '</div>' +
      '<div class="st">' + (mods || '无词条') + '</div>';
    d.addEventListener('click', function(){
      if(fusionFx) clearFusionFx();
      var idx = fusionPick.indexOf(w.uid);
      if(idx >= 0) fusionPick.splice(idx,1);
      else if(fusionPick.length < 2) fusionPick.push(w.uid);
      renderFusion();
    });
    list.appendChild(d);
  });

  var prev = document.getElementById('fusionPreview');
  var btn = document.getElementById('fusionDoBtn');
  prev.className = 'preview fusionPreview';
  if(fusionFx){
    prev.className = 'preview fusionPreview fxOn';
    prev.innerHTML = fusionFxHTML(fusionFx);
    btn.disabled = true;
  } else if(fusionPick.length === 2){
    var a = null, b = null;
    run.weapons.forEach(function(w){ if(w.uid === fusionPick[0]) a=w; if(w.uid === fusionPick[1]) b=w; });
    if(a && b){
      prev.innerHTML = fusionOmenHTML(a,b);
      prev.className = 'preview fusionPreview omenOn';
      btn.disabled = false;
    }
  } else {
    prev.innerHTML = '选择两把武器查看融合预览。融合会消耗这两把武器，产出带随机词条的新武器。';
    btn.disabled = true;
  }

  /* 词条重铸已移除：保留融合与进化两条主线 */

  var ew = curWeapon();
  document.getElementById('evoCost').innerHTML = '废料 <b>' + run.scrap + '</b> · 消耗 ' + evoCost();
  if(ew){
    var _ev = evoInfo(ew);
    if(canEvolve(ew)){
      var ch = evoChance(ew), pc = evoPerfectChance(ew);
      document.getElementById('evoBox').innerHTML =
        '融合次数 ' + (ew.fusCount||0) + ' · 觉醒 <b style="color:' + _ev.color + '">' + _ev.n + '</b><br>' +
        '成功率 <b style="color:' + (ch >= 100 ? '#7dffb0' : '#ffd166') + '">' + ch + '%</b>' +
        ' · 完美进化 <b style="color:#ffd166">' + pc + '%</b>' +
        (ew.evoTries ? (' · 已失败 ' + ew.evoTries + ' 次') : '') + '<br>' +
        '失败退还半价废料，并使下次成功率 +12%；成功率到 100% 时必定成功。' +
        (ew.evoTries ? '' : '（初始 65%）');
    } else {
      document.getElementById('evoBox').innerHTML =
        '当前武器融合次数 ' + (ew.fusCount||0) + '，' + (ew.evolved ? '已进化' : '再融合 1 次即可进化') + '。';
    }
  } else {
    document.getElementById('evoBox').textContent = '没有可进化的武器。';
  }
  var evoBtn = document.getElementById('evoBtn');
  evoBtn.disabled = !canEvolve(ew) || run.scrap < evoCost();
  evoBtn.textContent = canEvolve(ew) ? ('赌一把进化（' + evoChance(ew) + '%）') : '进化当前武器';
  if(fusionFx) evoBtn.disabled = true;
}

var EVO_MAP = {
  bolt:{n:'脉冲长枪', short:'脉冲+', dmg:1.35, cd:0.9, pierce:3, color:'#9df0ff'},
  flame:{n:'等离子洪流', short:'洪流', dmg:1.2, cd:0.95, pellets:2, mod:'burn', color:'#ffcf7a'},
  missile:{n:'蜂群母舰', short:'母舰', dmg:1.15, cd:0.92, pellets:2, mod:'homing', color:'#ffa8c8'},
  grenade:{n:'奇点榴弹', short:'奇点', dmg:1.3, cd:0.95, r:4, mod:'vamp', color:'#c9ffe4'},
  beam:{n:'湮灭光束', short:'湮灭', dmg:1.4, cd:0.95, mod:'burn', color:'#bff4ff'},
  saw:{n:'裂解锯', short:'裂解', dmg:1.2, cd:0.9, pellets:2, pierce:2, color:'#fff0a0'},
  chain:{n:'雷暴链', short:'雷暴', dmg:1.25, cd:0.92, mod:'chain', color:'#d0b0ff'},
  mine:{n:'集束雷场', short:'集束', dmg:1.2, cd:0.9, r:3, mod:'explosive', color:'#ffe680'}
};
function evoCost(){ return 80 + levelIndex*6; }
function canEvolve(w){ return !!(w && (w.fusCount||0) >= 2 && !w.evolved); }
function evoChance(w){
  if(!w) return 0;
  var tries = w.evoTries || 0;
  return Math.min(100, 65 + Math.max(0, (w.fusCount||0) - 2) * 8 + tries * 12);
}
function evoPerfectChance(w){
  return Math.min(40, 12 + ((w && w.evoTries) || 0) * 3);
}
function evolveWeapon(forceRoll, forcePerfect){
  var w = curWeapon();
  if(!w) return;
  clearFusionFx();
  if(!canEvolve(w)){ toast('需要融合过 2 次的武器'); SFX.empty(); return; }
  var cost = evoCost();
  if(run.scrap < cost){ toast('废料不足 · 需要 ' + cost); SFX.empty(); return; }

  var chance = evoChance(w), pchance = evoPerfectChance(w);
  var roll = (typeof forceRoll === 'number') ? forceRoll : Math.random()*100;
  if(roll >= chance){
    var refund = Math.floor(cost*0.5);
    run.scrap -= cost - refund;
    w.evoTries = (w.evoTries||0) + 1;
    setEvoFailFx(w);
    toast('觉醒失败 · 共鸣 +12% · 下次 ' + evoChance(w) + '%（退还 ' + refund + ' 废料）');
    SFX.empty();
    renderFusion();
    return;
  }

  var before = {dmg:w.dmg, cd:w.cd, cost:w.cost, dps:weaponDps(w), pellets:w.pellets,
    pierce:w.pierce, mods:(w.mods||[]).slice()};
  var arch = archOf(w);
  var info = evoInfo(w);
  var perfect = (typeof forcePerfect === 'boolean') ? forcePerfect : (Math.random()*100 < pchance);
  w.dmg = Math.round(w.dmg * 1.28 * (perfect?1.15:1) * 10)/10;
  w.cd = Math.max(4, Math.round(w.cd * (perfect?0.86:0.90) * 10)/10);
  w.cost = Math.round((w.cost||0) * 0.95 * 10)/10;
  w.pellets += (arch.pellets ? 1 : 0);
  w.pierce += (arch.pierce ? 1 : 0);
  w.r += 1;
  (arch.addMods||[]).forEach(function(m){ if(w.mods.indexOf(m) < 0 && w.mods.length < 4) w.mods.push(m); });
  w.name = info.n;
  w.short = info.core;
  w.color = perfect ? '#ffd166' : info.color;
  w.archetype = arch.id;
  w.evolved = true;
  w.evoTries = 0;
  w.perfect = perfect;
  w.tier = perfect ? 'legendary' : 'good';
  if(perfect) profile.perfectEvolves = (profile.perfectEvolves||0) + 1;
  checkAchievements();
  run.scrap -= cost;
  SFX.forge();
  if(perfect){ shake = Math.max(shake, 12); flashScreen = Math.max(flashScreen, 18); }
  setEvoFx(before, w, perfect);
  toast((perfect ? '完美觉醒！' : '武器觉醒 · ') + w.name);
  renderFusion();
}
function reforgeCost(){ return 30 + levelIndex*4; }
function reforgeCurrent(){
  var w = curWeapon();
  if(!w) return;
  var cost = reforgeCost();
  if(run.scrap < cost){ toast('废料不足 · 需要 ' + cost); SFX.empty(); return; }
  if(w.mods.length >= 4){ toast('该武器词条已满 4 条'); return; }
  var pool = FUSE_EXTRA.filter(function(m){ return w.mods.indexOf(m) < 0; });
  if(!pool.length){ toast('没有可重铸的词条'); return; }
  var add = pool[Math.floor(Math.random()*pool.length)];
  if(w.mods.length) w.mods[Math.floor(Math.random()*w.mods.length)] = add;
  else w.mods.push(add);
  run.scrap -= cost;
  SFX.forge();
  toast('重铸完成 · ' + (MOD_INFO[add] ? MOD_INFO[add].n : add));
  renderFusion();
}

function doFusion(){
  if(fusionPick.length !== 2) return;
  var a=null, b=null, ai=-1, bi=-1;
  run.weapons.forEach(function(w,i){
    if(w.uid === fusionPick[0]){ a=w; ai=i; }
    if(w.uid === fusionPick[1]){ b=w; bi=i; }
  });
  if(!a || !b) return;
  var base = {dmg:(a.dmg+b.dmg)/2, cd:(a.cd+b.cd)/2, cost:(a.cost+b.cost)/2,
    dps:(weaponDps(a)+weaponDps(b))/2};
  var out = fuseWeapons(a,b);
  var idxs = [ai,bi].sort(function(x,y){ return y-x; });
  idxs.forEach(function(i){ run.weapons.splice(i,1); });
  run.weapons.push(out);
  var _keep = player && run.weapons.some(function(x){ return x.uid === player.weapon; });
  if(!_keep){ run.weaponIdx = run.weapons.length-1; if(player) player.weapon = out.uid; }
  fusionPick = [];
  setFusionFx(out, base);
  if(out.reverted) shake = Math.max(shake, 20);
  else if(out.premium){ shake = Math.max(shake, 12); flashScreen = Math.max(flashScreen, 16); }
  SFX.forge();
  if(out.reverted || out.unstable) setTimeout(function(){ SFX.empty(); }, 150);
  toast(out.reverted ? ('融合回炉：变回 ' + out.name) : ('融合完成：' + out.name + (out.unstable?'（劣化）':'')));
  profile.fusions++;
  writeProfile();
  checkAchievements();
  renderFusion();
}

function countGear(gear){
  if(!gear) return 0;
  var n = 0;
  for(var k in gear){ if(gear[k]) n++; }
  return n;
}
function renderSave(){
  var body = document.getElementById('saveBody');
  if(!body) return;
  clearNode(body);
  var slots = readSlots();
  var labels = ['自动存档','存档 1','存档 2','存档 3'];
  for(var i=0;i<4;i++){
    (function(idx){
      var sl = slots[idx];
      var card = document.createElement('div');
      card.className = 'saveCard' + (idx===0?' auto':'') + (sl?'':' empty');

      var top = document.createElement('div');
      top.className = 'scTop';
      var nm = document.createElement('span');
      nm.className = 'scName';
      nm.textContent = labels[idx];
      top.appendChild(nm);
      var badge = document.createElement('span');
      badge.className = 'scBadge';
      badge.textContent = idx===0 ? 'AUTO' : 'MANUAL';
      top.appendChild(badge);
      card.appendChild(top);

      var main = document.createElement('div');
      main.className = 'scMain';
      if(sl){
        var ldef = LEVEL_DEFS[clamp(sl.level|0, 0, LEVEL_DEFS.length-1)] || {};
        main.innerHTML = '第 ' + ((sl.level|0)+1) + ' 关 · <b>' + (ldef.n||'未知区域') + '</b><br>' +
          'Lv.' + (sl.lvl||1) + ' · 得分 <b>' + (sl.score|0) + '</b> · 废料 ' + (sl.scrap|0);
      } else {
        main.innerHTML = '<span class="scEmpty">空槽位 · 可以写入当前进度</span>';
      }
      card.appendChild(main);

      var meta = document.createElement('div');
      meta.className = 'scMeta';
      if(sl){
        var t = new Date(sl.at);
        var dstr = t.toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'});
        meta.innerHTML = '<span>' + dstr + '</span><span>' + ((sl.weapons||[]).length) +
          ' 武器</span><span>' + countGear(sl.gear) + ' 装备</span>';
      } else {
        meta.innerHTML = '<span>暂无记录</span>';
      }
      card.appendChild(meta);

      var btns = document.createElement('div');
      btns.className = 'scBtns';
      var saveBtn = document.createElement('button');
      saveBtn.className = 'primary';
      saveBtn.textContent = idx===0 ? '写入自动' : (sl ? '覆盖保存' : '保存到此槽');
      saveBtn.disabled = (idx === 0);
      saveBtn.addEventListener('click', function(){ saveSlot(idx); renderSave(); });
      var loadBtn = document.createElement('button');
      loadBtn.textContent = '读取';
      loadBtn.disabled = !sl;
      loadBtn.addEventListener('click', function(){ loadSlot(idx); });
      var delBtn = document.createElement('button');
      delBtn.className = 'danger';
      delBtn.textContent = '删除';
      delBtn.disabled = !sl || idx === 0;
      delBtn.addEventListener('click', function(){ deleteSlot(idx); });
      btns.appendChild(saveBtn); btns.appendChild(loadBtn); btns.appendChild(delBtn);
      card.appendChild(btns);

      body.appendChild(card);
    })(i);
  }
}

/* ============================================================
   19. 主更新
   ============================================================ */
function update(){
  tick++;
  if(TOUCH.on){
    var _wantPlay = (state === 'playing' && !activePanel);
    if(_wantPlay !== TOUCH.playOn){
      TOUCH.playOn = _wantPlay;
      document.body.classList.toggle('play', _wantPlay);
      if(!_wantPlay){
        var _pb = document.querySelectorAll('#touchUI .tbtn.pressed');
        for(var _pi=0;_pi<_pb.length;_pi++) _pb[_pi].classList.remove('pressed');
        var _z = document.getElementById('stickZone'); if(_z) _z.classList.remove('active');
        var _k = document.getElementById('stickKnob'); if(_k) _k.style.transform = 'translate(0,0)';
        keys.KeyA = keys.KeyD = false;
        if(!keys.__downHold) keys.KeyS = false;
        TOUCH.firing = false; jumpHeld = false;
        TOUCH.aimX = 0; TOUCH.aimY = 0; TOUCH.aimMag = 0; TOUCH.aimActive = false;
        if(typeof mouse !== 'undefined' && mouse) mouse.down = false;
      }
    }
  }
  if(particles.length > PERF.maxParticles) particles.splice(0, particles.length - PERF.maxParticles);
  if(effects.length > PERF.maxEffects) effects.splice(0, effects.length - PERF.maxEffects);
  if(dmgTexts.length > PERF.maxTexts) dmgTexts.splice(0, dmgTexts.length - PERF.maxTexts);
  if(!SET.shake) shake = 0;
  else if(shake > 0.4) shake *= 0.9; else shake = 0;
  if(flashScreen > 0) flashScreen--;
  if(levelPillarT > 0) levelPillarT--;
  if(skillFx && skillFx.t > 0){ skillFx.t--; if(skillFx.t <= 0) skillFx = null; }
  if(hurtFxT > 0) hurtFxT--;
  if(toastT > 0) toastT--;
  if(achPopup){ achPopup.t--; if(achPopup.t <= 0) achPopup = achQueue.shift() || null; }
  if(state === 'playing' && paT > 0) paT--;

  if(hitstop > 0){ hitstop--; updateParticles(); updateEffects(); return; }

  if(state === 'playing'){
    elapsed++;
    if(comboT > 0){ comboT--; if(comboT === 0) combo = 0; }
    if(quickGearT > 0) quickGearT--;
    BGM.setCombo(combo);
    updatePlayer();
    updateEnemies();
    updateElites();
    updateBoss();
    updatePlayerBullets();
    updateEnemyBullets();
    updateMines();
    updateHazards();
    updateTraps();
    updateItems();
    updateEffects();
    updateCamera();
    updateObjective();
    updateTouchUse();
    checkExit();
    if(winT > 0){ winT--; if(winT === 0) levelClear(); }
    if(bossGateT > 0 && bossGateT < 90) bossGateT++;
  } else if(state === 'dying'){
    deathT--;
    updateEnemyBullets();
    updateHazards();
    updateParticles();
    updateEffects();
    if(deathT <= 0 && state === 'dying'){
      state = 'over';
      document.getElementById('overName').textContent = '第 ' + (levelIndex+1) + ' 关 · ' + LEVEL_DEFS[levelIndex].n;
      fillStats('overStats');
      showScreen('over');
    }
    return;
  } else if(state === 'title' || state === 'clear' || state === 'victory'){
    updateParticles(); updateEffects(); return;
  } else if(state === 'paused'){ return; }

  updateParticles();
}

/* ============================================================
   20. 渲染
   ============================================================ */
var scanPattern = (function(){
  var c = document.createElement('canvas');
  c.width = 2; c.height = 3;
  var g = c.getContext('2d');
  if(!g) return null;
  g.fillStyle = 'rgba(0,0,0,0.55)';
  g.fillRect(0,0,2,1);
  return ctx.createPattern(c,'repeat');
})();

function theme(){ return THEMES[level ? level.theme : 'foundry'] || THEMES.foundry; }

var bgCache = {key:'', cv:null};
function bgBaseCanvas(){
  var th = theme();
  var key = th.sky.join('|') + '@' + W + 'x' + H;
  if(bgCache.key === key && bgCache.cv) return bgCache.cv;
  var cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  var c = cv.getContext('2d');
  var g = c.createLinearGradient(0,0,0,H);
  g.addColorStop(0, th.sky[0]);
  g.addColorStop(0.46, th.sky[1]);
  g.addColorStop(0.82, th.sky[2]);
  g.addColorStop(1, '#06080d');
  c.fillStyle = g; c.fillRect(0,0,W,H);
  bgCache.key = key; bgCache.cv = cv;
  return cv;
}
function drawBackground(){
  var th = theme();
  // 天空渐变每帧新建渐变很贵：缓存成离屏画布，逐帧只贴图
  ctx.drawImage(bgBaseCanvas(), 0, 0, W, H);

  if(!PERF.lowFx){
    var glowX = 260 - (cam.x*0.04)%900;
    var rg = ctx.createRadialGradient(glowX,120,10,glowX,120,340);
    rg.addColorStop(0, 'rgba(' + th.glow + ',0.16)');
    rg.addColorStop(1, 'rgba(' + th.glow + ',0)');
    ctx.fillStyle = rg; ctx.fillRect(0,0,W,H);
  }

  var off = (cam.x*0.10)%620;
  for(var i=-1;i<3;i++){
    var bx = i*620-off;
    ctx.fillStyle = th.far;
    ctx.beginPath();
    ctx.moveTo(bx+50,470); ctx.lineTo(bx+50,322);
    ctx.quadraticCurveTo(bx+50,296,bx+96,296);
    ctx.lineTo(bx+188,296);
    ctx.quadraticCurveTo(bx+234,296,bx+234,322);
    ctx.lineTo(bx+234,470); ctx.closePath(); ctx.fill();
    ctx.fillRect(bx+270,150,30,320);
    ctx.fillRect(bx+264,150,42,14);
    ctx.fillRect(bx+276,118,18,36);
    ctx.fillStyle = th.mid;
    ctx.fillRect(bx+330,236,150,20);
    ctx.fillRect(bx+456,236,22,234);
    for(var w=0;w<5;w++){
      var lit = ((tick+w*37+i*13)%160) < 120;
      ctx.fillStyle = lit ? 'rgba(255,190,110,0.2)' : 'rgba(255,190,110,0.06)';
      ctx.fillRect(bx+76+w*26,340,12,8);
      ctx.fillRect(bx+76+w*26,366,12,8);
    }
  }

  off = (cam.x*0.28)%420;
  for(var j=-1;j<4;j++){
    var gx = j*420-off;
    drawGear(gx+90,250,62,12,tick*0.004+j,th.mid);
    drawGear(gx+230,150,40,10,-tick*0.006+j,th.mid);
    ctx.fillStyle = th.mid;
    ctx.fillRect(gx,392,300,16);
    ctx.fillRect(gx+60,408,16,62);
    ctx.fillStyle = 'rgba(' + th.glow + ',0.10)';
    ctx.beginPath(); ctx.arc(gx+160,340,40,0,TAU); ctx.fill();
  }

  off = (cam.x*0.55)%300;
  for(var k=-1;k<5;k++){
    var cx2 = k*300-off;
    ctx.fillStyle = th.near;
    ctx.fillRect(cx2+232,0,22,300);
    ctx.fillRect(cx2+228,0,30,10);
    ctx.fillRect(cx2+70,0,8,120);
    ctx.fillRect(cx2+40,0,64,14);
  }

  ctx.fillStyle = 'rgba(6,12,20,0.95)';
  ctx.fillRect(0,0,W,26);
  ctx.fillStyle = 'rgba(60,110,150,0.25)';
  ctx.fillRect(0,25,W,1);
}

function drawGearIcon(x,y,r,teeth,rot,color){
  ctx.save(); ctx.translate(x,y); ctx.rotate(rot);
  ctx.beginPath();
  for(var i=0;i<teeth*2;i++){
    var a = i/(teeth*2)*TAU;
    var rr = (i%2===0)?r:r*1.15;
    if(i===0) ctx.moveTo(Math.cos(a)*rr, Math.sin(a)*rr);
    else ctx.lineTo(Math.cos(a)*rr, Math.sin(a)*rr);
  }
  ctx.closePath(); ctx.fillStyle = color; ctx.fill();
  ctx.beginPath(); ctx.arc(0,0,r*0.52,0,TAU);
  ctx.fillStyle = 'rgba(8,16,26,0.85)'; ctx.fill();
  ctx.restore();
}
function drawGear(x,y,r,teeth,rot,color){ drawGearIcon(x,y,r,teeth,rot,color); }

/* ============================================================
   15. 场景材质：程序化贴图（一次生成）+ 金属构件
   ============================================================ */
var TEX_SRC = {}, TEX_PAT = {};
function texMake(key, w, h, paint){
  if(TEX_SRC[key]) return TEX_SRC[key];
  var c = document.createElement('canvas');
  c.width = w; c.height = h;
  paint(c.getContext('2d'), w, h);
  TEX_SRC[key] = c;
  return c;
}
function texPat(key, w, h, paint){
  if(TEX_PAT[key]) return TEX_PAT[key];
  TEX_PAT[key] = ctx.createPattern(texMake(key, w, h, paint), 'repeat');
  return TEX_PAT[key];
}
/* 钢板贴图：拉丝 + 麻点 + 锈迹 */
function paintSteelPlate(g, w, h){
  g.fillStyle = '#1a2632';
  g.fillRect(0, 0, w, h);
  var n = Math.round(w * h / 700);
  for(var i = 0; i < n; i++){
    var y = Math.random() * h, x = Math.random() * w;
    var len = 12 + Math.random() * 78;
    g.strokeStyle = Math.random() < 0.55
      ? 'rgba(132,172,206,' + (0.012 + Math.random() * 0.048) + ')'
      : 'rgba(3,8,13,' + (0.03 + Math.random() * 0.075) + ')';
    g.lineWidth = Math.random() < 0.84 ? 1 : 2;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + len, y + (Math.random() - 0.5) * 1.3);
    g.stroke();
  }
  for(var j = 0; j < n; j++){
    var px = Math.random() * w, py = Math.random() * h, rr = 0.4 + Math.random() * 1.6;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(178,212,238,0.05)' : 'rgba(0,0,0,0.11)';
    g.beginPath(); g.arc(px, py, rr, 0, TAU); g.fill();
  }
  for(var k = 0; k < 9; k++){
    var sx = Math.random() * w, sy = Math.random() * h, rad = 7 + Math.random() * 22;
    var gg = g.createRadialGradient(sx, sy, 1, sx, sy, rad);
    gg.addColorStop(0, 'rgba(126,70,32,0.15)');
    gg.addColorStop(0.55, 'rgba(96,56,28,0.07)');
    gg.addColorStop(1, 'rgba(96,56,28,0)');
    g.fillStyle = gg;
    g.beginPath(); g.arc(sx, sy, rad, 0, TAU); g.fill();
  }
}
/* 六角螺栓：暗底 + 亮顶 + 边缘光 */
function boltAt(x, y, r){
  var g = ctx.createRadialGradient(x - r * 0.4, y - r * 0.45, r * 0.12, x, y, r * 1.35);
  g.addColorStop(0, 'rgba(226,244,255,0.9)');
  g.addColorStop(0.4, 'rgba(150,180,204,0.9)');
  g.addColorStop(0.78, 'rgba(52,72,90,0.95)');
  g.addColorStop(1, 'rgba(9,16,23,0.9)');
  ctx.beginPath();
  for(var i = 0; i < 6; i++){
    var a = i / 6 * TAU + 0.26;
    var px = x + Math.cos(a) * r, py = y + Math.sin(a) * r;
    if(i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = 'rgba(4,9,14,0.5)';
  ctx.lineWidth = Math.max(0.5, r * 0.2);
  ctx.stroke();
}
/* 金属立面：贴图 + 竖向明暗 + 面板缝 + 底部积灰 */
function metalFace(x, y, w, h, opt){
  opt = opt || {};
  var pat = texPat('steel', 256, 256, paintSteelPlate);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = pat; ctx.fillRect(x, y, w, h);
  var g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, 'rgba(122,162,198,0.22)');
  g.addColorStop(0.20, 'rgba(44,66,88,0.05)');
  g.addColorStop(0.62, 'rgba(4,9,15,0.18)');
  g.addColorStop(1, 'rgba(1,4,8,0.55)');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  var seam = opt.seam || 0;
  if(seam > 0){
    for(var sx = x + seam; sx < x + w - 6; sx += seam){
      ctx.fillStyle = 'rgba(2,6,11,0.55)'; ctx.fillRect(sx, y, 2, h);
      ctx.fillStyle = 'rgba(128,168,200,0.14)'; ctx.fillRect(sx + 2, y, 1, h);
    }
  }
  var ao = Math.min(22, h * 0.42);
  var ag = ctx.createLinearGradient(0, y + h - ao, 0, y + h);
  ag.addColorStop(0, 'rgba(0,0,0,0)'); ag.addColorStop(1, 'rgba(0,0,0,0.45)');
  ctx.fillStyle = ag; ctx.fillRect(x, y + h - ao, w, ao);
  ctx.restore();
}
/* 受光顶面：倒角高光 */
function metalTop(x, y, w, h){
  var g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#96bcd8');
  g.addColorStop(0.24, '#5f88aa');
  g.addColorStop(0.62, '#3a596f');
  g.addColorStop(1, '#1d2f3d');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = 'rgba(232,248,255,0.66)'; ctx.fillRect(x, y, w, 1.2);
  ctx.fillStyle = 'rgba(4,10,16,0.5)'; ctx.fillRect(x, y + h - 1, w, 1);
}

function drawPits(){
  for(var i=0;i<pits.length;i++){
    var p = pits[i];
    var depth = ctx.createLinearGradient(0, GY, 0, H);
    depth.addColorStop(0,'#070c12');
    depth.addColorStop(0.55,'#04080f');
    depth.addColorStop(1,'#0c0503');
    ctx.fillStyle = depth; ctx.fillRect(p.x, GY, p.w, H-GY+10);
    /* 井底热源，缓慢呼吸 */
    var heat = 0.34 + Math.sin(tick*0.05 + i*1.7) * 0.10;
    var gl = ctx.createLinearGradient(0, H-34, 0, H);
    gl.addColorStop(0,'rgba(255,90,40,0)');
    gl.addColorStop(0.65,'rgba(255,110,50,' + (heat*0.6) + ')');
    gl.addColorStop(1,'rgba(255,150,80,' + heat + ')');
    ctx.fillStyle = gl; ctx.fillRect(p.x+4, H-34, p.w-8, 34);
    /* 井壁导轨 */
    for(var sde=0;sde<2;sde++){
      var rx = sde ? p.x + p.w - 7 : p.x + 1;
      var rgd = ctx.createLinearGradient(rx, 0, rx + 6, 0);
      rgd.addColorStop(0, sde ? 'rgba(96,132,166,0.26)' : 'rgba(128,166,198,0.34)');
      rgd.addColorStop(1, 'rgba(2,6,10,0.62)');
      ctx.fillStyle = rgd; ctx.fillRect(rx, GY, 6, H-GY);
      for(var by = GY + 10; by < H - 4; by += 22) boltAt(rx + 3, by, 1.7);
    }
    /* 边缘环境光遮蔽 */
    var e1 = ctx.createLinearGradient(p.x, 0, p.x + 16, 0);
    e1.addColorStop(0,'rgba(0,0,0,0.55)'); e1.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = e1; ctx.fillRect(p.x, GY, 16, H-GY);
    var e2 = ctx.createLinearGradient(p.x + p.w, 0, p.x + p.w - 16, 0);
    e2.addColorStop(0,'rgba(0,0,0,0.45)'); e2.addColorStop(1,'rgba(0,0,0,0)');
    ctx.fillStyle = e2; ctx.fillRect(p.x + p.w - 16, GY, 16, H-GY);
  }
}

function drawStripe(x,y,w){
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, 9); ctx.clip();
  ctx.fillStyle = '#0d1319'; ctx.fillRect(x, y, w, 9);
  for(var i=-9;i<w+14;i+=14){
    ctx.fillStyle = 'rgba(255,186,64,0.84)';
    ctx.beginPath();
    ctx.moveTo(x+i, y+9); ctx.lineTo(x+i+7, y); ctx.lineTo(x+i+14, y); ctx.lineTo(x+i+7, y+9);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,232,180,0.22)'; ctx.fillRect(x, y, w, 1.4);
  ctx.fillStyle = 'rgba(0,0,0,0.4)'; ctx.fillRect(x, y+8, w, 1);
  var sg = ctx.createLinearGradient(x, 0, x+w, 0);
  sg.addColorStop(0,'rgba(0,0,0,0.4)'); sg.addColorStop(0.3,'rgba(0,0,0,0)');
  sg.addColorStop(0.7,'rgba(0,0,0,0)'); sg.addColorStop(1,'rgba(0,0,0,0.4)');
  ctx.fillStyle = sg; ctx.fillRect(x, y, w, 9);
  ctx.restore();
}

function drawGrounds(){
  for(var i=0;i<solids.length;i++){
    var s = solids[i];
    var topH = 10;
    /* 立面钢板 */
    metalFace(s.x, s.y + topH, s.w, s.h - topH, {seam: 108});
    /* 接地暗影 */
    var foot = ctx.createLinearGradient(0, H-12, 0, H);
    foot.addColorStop(0,'rgba(0,0,0,0)'); foot.addColorStop(1,'rgba(0,0,0,0.85)');
    ctx.fillStyle = foot; ctx.fillRect(s.x, H-12, s.w, 12);
    /* 顶部受光盖板 */
    metalTop(s.x, s.y, s.w, topH);
    /* 盖板分缝 */
    for(var cx=s.x+132; cx<s.x+s.w-40; cx+=132){
      ctx.fillStyle = 'rgba(4,9,15,0.5)'; ctx.fillRect(cx, s.y, 1.6, topH);
      ctx.fillStyle = 'rgba(190,226,255,0.13)'; ctx.fillRect(cx+1.6, s.y, 1, topH);
    }
    /* 盖板螺栓 */
    for(var bx=s.x+22; bx<s.x+s.w-14; bx+=52) boltAt(bx, s.y+5.4, 2.1);
    /* 立面螺栓两排 */
    for(var rx=s.x+42; rx<s.x+s.w-20; rx+=108){
      boltAt(rx, s.y+23, 2.4);
      boltAt(rx, s.y+41, 2.4);
    }
    /* 检修灯 */
    var on = ((tick + i*41) % 150) < 92;
    if(on) softGlow(s.x+27, s.y+23, 12, 'rgba(255,178,88,0.26)');
    ctx.beginPath(); ctx.arc(s.x+27, s.y+23, 2.6, 0, TAU);
    ctx.fillStyle = on ? '#ffc46a' : '#4a3520'; ctx.fill();
    ctx.strokeStyle = 'rgba(10,16,22,0.7)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(s.x+27, s.y+23, 3.6, 0, TAU); ctx.stroke();
    /* 井边警示条 */
    var sw = Math.min(44, s.w*0.32);
    if(s.leftPit) drawStripe(s.x, s.y + 0.5, sw);
    if(s.rightPit) drawStripe(s.x + s.w - sw, s.y + 0.5, sw);
    /* 边缘高光 / 暗边 */
    ctx.fillStyle = 'rgba(190,225,250,0.16)'; ctx.fillRect(s.x, s.y+topH, 1.5, s.h-topH);
    ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillRect(s.x+s.w-2, s.y+topH, 2, s.h-topH);
  }
}

function drawPlatforms(){
  for(var i=0;i<platforms.length;i++){
    var p = platforms[i];
    /* 吊索 */
    for(var sde=0;sde<2;sde++){
      var px0 = sde ? p.x + p.w - 16 : p.x + 16;
      ctx.strokeStyle = 'rgba(96,132,164,0.22)';
      ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(px0, p.y); ctx.lineTo(px0 - (sde?5:-5), 0); ctx.stroke();
      for(var cy2 = p.y - 10; cy2 > 4; cy2 -= 13){
        var off = (p.y - cy2) * 0.05 * (sde ? 1 : -1);
        ctx.strokeStyle = 'rgba(150,190,222,0.40)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.ellipse(px0 + off, cy2, 2.5, 5, 0, 0, TAU); ctx.stroke();
      }
    }
    /* 梁体 */
    metalFace(p.x, p.y + 6, p.w, 13, {seam: 0});
    metalTop(p.x, p.y, p.w, 6.5);
    /* 梁下投影 */
    var sh = ctx.createLinearGradient(0, p.y + 19, 0, p.y + 34);
    sh.addColorStop(0, 'rgba(0,0,0,0.42)'); sh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = sh; ctx.fillRect(p.x + 3, p.y + 19, p.w - 6, 15);
    /* 端头支撑座 */
    for(var e=0;e<2;e++){
      var ex = e ? p.x + p.w - 13 : p.x + 1;
      var g2 = ctx.createLinearGradient(0, p.y + 6, 0, p.y + 20);
      g2.addColorStop(0, 'rgba(122,162,196,0.6)'); g2.addColorStop(1, 'rgba(16,28,40,0.92)');
      ctx.fillStyle = g2;
      ctx.fillRect(ex, p.y + 6, 12, 13);
      boltAt(ex + 6, p.y + 12, 1.4);
    }
    /* 螺栓与防滑纹 */
    for(var bx = p.x + 14; bx < p.x + p.w - 6; bx += 28) boltAt(bx, p.y + 12, 1.6);
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    for(var tx = p.x + 6; tx < p.x + p.w - 4; tx += 9) ctx.fillRect(tx, p.y + 2.2, 4, 1);
  }
}

function drawCheckpoint(){
  if(!level || !level.checkpointX) return;
  var x = level.checkpointX, on = !!level.checkpointOn;
  var pulse = 0.5 + Math.sin(tick*0.08)*0.3;
  ctx.save();
  ctx.strokeStyle = on ? 'rgba(125,255,176,0.75)' : 'rgba(140,220,255,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x, GY); ctx.lineTo(x, GY-84); ctx.stroke();
  glowCircle(x, GY-92, 13+pulse*6, on?'rgba(125,255,176,0.30)':'rgba(140,220,255,0.20)');
  ctx.fillStyle = on ? '#7dffb0' : '#8fe6ff';
  ctx.beginPath(); ctx.arc(x, GY-92, 5, 0, TAU); ctx.fill();
  ctx.font = '700 9px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = on ? 'rgba(125,255,176,0.9)' : 'rgba(160,220,245,0.65)';
  ctx.fillText(on ? '检查点' : 'CHECKPOINT', x, GY-108);
  ctx.textAlign = 'left';
  ctx.restore();
}
function drawDoorAt(x, near, topLabel, farTxt, nearTxt){
  var pulse = 0.5+Math.sin(tick*0.09)*0.3;
  ctx.save();
  ctx.translate(x, GY);

  /* 地面光池 */
  var pool = ctx.createRadialGradient(0, -3, 3, 0, -3, 66);
  pool.addColorStop(0, 'rgba(96,232,255,' + (0.16 + near*0.16) + ')');
  pool.addColorStop(1, 'rgba(96,232,255,0)');
  ctx.fillStyle = pool;
  ctx.beginPath(); ctx.ellipse(0, -3, 66, 12, 0, 0, TAU); ctx.fill();

  /* 门柱 */
  for(var sde=0;sde<2;sde++){
    var px = sde ? 50 : -50;
    metalFace(px-8, -110, 16, 110, {seam: 0});
    metalTop(px-8, -112, 16, 3);
    /* 警示条 */
    for(var i=0;i<5;i++){
      ctx.fillStyle = i%2 ? 'rgba(255,180,68,0.62)' : 'rgba(9,15,21,0.72)';
      ctx.fillRect(px-5.5, -101+i*19, 11, 8);
    }
    ctx.fillStyle = 'rgba(255,228,180,0.18)';
    ctx.fillRect(px-5.5, -101, 11, 1);
    /* 状态侧灯 */
    for(var li=0;li<3;li++){
      var on = ((tick+li*12+sde*6)%54) < 34;
      if(on) softGlow(px + (sde?-12:12), -26-li*26, 8, 'rgba(140,235,255,0.36)');
      ctx.beginPath(); ctx.arc(px + (sde?-12:12), -26-li*26, 2.6, 0, TAU);
      ctx.fillStyle = on?'#a6f0ff':'#24475a'; ctx.fill();
    }
    /* 螺栓 */
    boltAt(px, -106, 2.1);
    boltAt(px, -8, 2.1);
    /* 底座 */
    metalFace(px-12, -8, 24, 9, {seam: 0});
    metalTop(px-12, -10, 24, 3);
  }

  /* 顶梁 */
  metalFace(-64, -118, 128, 12, {seam: 34});
  metalTop(-64, -120, 128, 3.2);
  boltAt(-54, -112, 1.9); boltAt(54, -112, 1.9);
  ctx.beginPath(); ctx.arc(0, -111, 2.4, 0, TAU);
  ctx.fillStyle = (tick % 40) < 24 ? '#ffd166' : '#4a3a1c'; ctx.fill();

  /* 能量幕 */
  var hy0 = -100, hy1 = -4, hw = 40;
  ctx.save();
  rrect(-hw, hy0, hw*2, hy1-hy0, 7); ctx.clip();
  var lg = ctx.createLinearGradient(0,hy1,0,hy0);
  lg.addColorStop(0,'rgba(70,215,250,'+(0.09+near*0.10)+')');
  lg.addColorStop(0.5,'rgba(150,250,255,'+(0.22+near*0.22)+')');
  lg.addColorStop(1,'rgba(70,215,250,'+(0.07+near*0.10)+')');
  ctx.fillStyle = lg; ctx.fillRect(-hw, hy0, hw*2, hy1-hy0);
  for(var st=0;st<3;st++){
    var yy = hy1 - ((tick*1.3 + st*36) % (hy1-hy0));
    ctx.fillStyle = 'rgba(205,250,255,'+(0.09+near*0.12)+')';
    ctx.fillRect(-hw, yy, hw*2, 7);
  }
  ctx.strokeStyle = 'rgba(140,235,255,.12)'; ctx.lineWidth = 1;
  for(var gy2=hy0+12; gy2<hy1; gy2+=15){
    ctx.beginPath(); ctx.moveTo(-hw,gy2); ctx.lineTo(hw,gy2); ctx.stroke();
  }
  ctx.restore();

  /* 门框 */
  ctx.strokeStyle = 'rgba(120,240,255,'+(0.44+near*0.42)+')';
  ctx.lineWidth = 3;
  rrect(-hw, hy0, hw*2, hy1-hy0, 7); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,240,255,'+(0.10+near*0.16)+')';
  ctx.lineWidth = 8;
  rrect(-hw-5, hy0-5, hw*2+10, hy1-hy0+10, 10); ctx.stroke();

  /* 状态灯条 */
  for(var u=0;u<6;u++){
    var lit = (tick*0.05 + u*0.16) % 1 < 0.5;
    ctx.fillStyle = lit ? 'rgba(140,250,255,'+(0.5+near*0.4)+')' : 'rgba(40,80,100,.5)';
    ctx.fillRect(-34+u*12, -114, 8, 3);
  }

  /* 标识 */
  ctx.textAlign = 'center';
  ctx.font = '900 12px "Segoe UI","Microsoft YaHei",sans-serif';
  ctx.fillStyle = 'rgba(180,245,255,'+(0.75+near*0.25)+')';
  ctx.fillText(topLabel || 'EXIT', 0, -126);
  ctx.font = '700 8.5px "Microsoft YaHei",sans-serif';
  ctx.fillStyle = 'rgba(150,215,240,'+(0.5+near*0.4)+')';
  ctx.fillText(near > 0.55 ? nearTxt : farTxt, 0, -138);

  /* 接近箭头 */
  if(near > 0.2){
    ctx.fillStyle = 'rgba(150,250,255,'+((0.3+near*0.5)*pulse*2)+')';
    for(var ar=0;ar<2;ar++){
      var off = ((tick*0.08 + ar*0.5) % 1);
      ctx.beginPath();
      ctx.moveTo(64 + off*10, -54);
      ctx.lineTo(74 + off*10, -48);
      ctx.lineTo(64 + off*10, -42);
      ctx.closePath(); ctx.fill();
    }
  }
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawExit(){
  if(!level) return;
  var isBoss = level.type === 'boss';
  var locked = isBoss ? !(boss && boss.dead) : enemies.length > 0;
  var x = exitX || (levelW - 90);
  var d = player ? Math.abs(player.x - x) : 400;
  var near = clamp(1 - d/300, 0, 1);
  var remain = isBoss ? ((boss && !boss.dead) ? 1 : 0) : enemies.length;
  var fade = 1;
  if(isBoss && bossGateT >= 1 && bossGateT < 42){
    var k = bossGateT / 42;
    fade = 0.55 + 0.45 * k;
    /* 解锁冲击环 */
    ctx.save();
    ctx.globalAlpha = (1 - k) * 0.8;
    ctx.strokeStyle = 'rgba(150,250,255,0.9)';
    ctx.lineWidth = 3 * (1 - k) + 0.5;
    ctx.beginPath();
    ctx.ellipse(x, GY - 56, 26 + k * 78, 30 + k * 62, 0, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.globalAlpha = (locked ? 0.62 : 1) * fade;
  drawDoorAt(x, near, locked ? 'LOCKED' : 'EXIT',
    locked ? ('剩余目标 ' + remain) : '出口 · 前方',
    locked ? (isBoss ? '击破守卫后开启' : '清场后开启') : '出口 · 进入');
  ctx.restore();
}

function drawBench(b){
  var x = b.x, y = b.y, near = nearBench();
  ctx.save();
  ctx.translate(x, y);
  /* 投影 */
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(0, 1, 42, 5.5, 0, 0, TAU); ctx.fill();
  /* 机身 */
  metalFace(-38, -62, 76, 60, {seam: 0});
  metalTop(-40, -65, 80, 4);
  /* 柜门缝与把手 */
  ctx.fillStyle = 'rgba(3,8,12,0.6)'; ctx.fillRect(-34, -46, 68, 1.4);
  ctx.fillStyle = 'rgba(4,10,16,0.55)'; ctx.fillRect(6, -44, 2, 40);
  ctx.fillStyle = 'rgba(128,168,200,0.4)'; ctx.fillRect(16, -30, 12, 2.4);
  /* 螺栓 */
  boltAt(-32, -56, 1.9); boltAt(32, -56, 1.9);
  boltAt(-32, -8, 1.9); boltAt(32, -8, 1.9);
  /* 屏幕凹槽 */
  ctx.fillStyle = '#050d14'; rrect(-30, -42, 30, 24, 3); ctx.fill();
  var sg = ctx.createLinearGradient(0, -42, 0, -18);
  sg.addColorStop(0, 'rgba(80,225,255,0.34)');
  sg.addColorStop(1, 'rgba(24,90,120,0.06)');
  ctx.fillStyle = sg; ctx.fillRect(-28, -40, 26, 20);
  for(var sy = -38; sy < -20; sy += 3){
    ctx.fillStyle = 'rgba(3,14,22,0.5)'; ctx.fillRect(-28, sy, 26, 1);
  }
  ctx.strokeStyle = near ? '#9ffcff' : 'rgba(120,225,245,0.8)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for(var wx = -26; wx <= -2; wx += 2){
    var wy = -30 + Math.sin((wx + tick*1.1) * 0.42) * 4;
    if(wx === -26) ctx.moveTo(wx, wy); else ctx.lineTo(wx, wy);
  }
  ctx.stroke();
  /* 全息合成环 */
  var bob = Math.sin(tick*0.07)*3;
  ctx.globalAlpha = 0.5+Math.sin(tick*0.09)*0.2;
  glowCircle(0, -88+bob, 20, 'rgba(80,240,255,0.26)');
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#7dfaff'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, -88+bob, 10, 0, TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10,-88+bob); ctx.lineTo(10,-88+bob); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0,-98+bob); ctx.lineTo(0,-78+bob); ctx.stroke();
  /* 标签 */
  ctx.font = '700 9px "Segoe UI","Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = near ? '#9ffcff' : 'rgba(140,200,220,0.55)';
  ctx.fillText(near ? 'F 合成台' : '合成台', 0, -110);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawShop(s){
  var x = s.x, y = GY, near = nearShop();
  ctx.save();
  ctx.translate(x, y);
  /* 投影 */
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath(); ctx.ellipse(0, 1, 42, 5.5, 0, 0, TAU); ctx.fill();
  /* 机柜 */
  metalFace(-38, -74, 76, 72, {seam: 0});
  metalTop(-40, -77, 80, 4);
  /* 橱窗 */
  ctx.fillStyle = '#081119'; rrect(-31, -68, 62, 44, 3); ctx.fill();
  var ig = ctx.createLinearGradient(0, -68, 0, -24);
  ig.addColorStop(0, 'rgba(90,220,255,0.15)');
  ig.addColorStop(1, 'rgba(20,60,80,0.05)');
  ctx.fillStyle = ig; ctx.fillRect(-29, -66, 58, 40);
  /* 货架与货品 */
  for(var i = 0; i < 3; i++){
    ctx.fillStyle = 'rgba(120,170,200,0.30)';
    ctx.fillRect(-29, -56 + i*13, 58, 1.2);
    for(var k = 0; k < 3; k++){
      var warm = (i + k) % 3 === 0;
      if(warm) softGlow(-20 + k*18, -60 + i*13, 8, 'rgba(125,255,176,0.30)');
      ctx.fillStyle = warm ? '#8bffb0' : '#7fd8ff';
      rrect(-23 + k*18, -63 + i*13, 8, 7, 1.5); ctx.fill();
    }
  }
  /* 玻璃反光 */
  ctx.save();
  rrect(-31, -68, 62, 44, 3); ctx.clip();
  ctx.fillStyle = 'rgba(220,246,255,0.10)';
  ctx.beginPath();
  ctx.moveTo(-31, -30); ctx.lineTo(-6, -68); ctx.lineTo(8, -68); ctx.lineTo(-18, -30);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(140,220,240,0.38)'; ctx.lineWidth = 1.2;
  rrect(-31, -68, 62, 44, 3); ctx.stroke();
  /* 出货口 */
  ctx.fillStyle = '#040b10'; rrect(-24, -21, 48, 12, 2); ctx.fill();
  ctx.fillStyle = 'rgba(120,240,255,0.22)'; ctx.fillRect(-22, -19, 44, 1);
  /* 灯带与螺栓 */
  var lit = 0.5 + Math.sin(tick*0.06)*0.2;
  ctx.fillStyle = 'rgba(120,240,255,' + lit + ')';
  ctx.fillRect(-30, -71, 60, 1.6);
  boltAt(-33, -72, 1.8); boltAt(33, -72, 1.8);
  boltAt(-33, -6, 1.8); boltAt(33, -6, 1.8);
  /* 标签 */
  ctx.font = '700 9px "Segoe UI","Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = near ? '#9ffcff' : 'rgba(140,200,220,0.55)';
  ctx.fillText(near ? 'F 商店 · 废料 ' + run.scrap : '废料商店', 0, -86);
  ctx.textAlign = 'left';
  ctx.restore();
}

function drawHazards(){
  for(var i=0;i<hazards.length;i++){
    var hz = hazards[i];
    if(hz.kind === 'spike'){
      metalFace(hz.x, hz.y+9, hz.w, 9, {seam: 0});
      metalTop(hz.x, hz.y+8, hz.w, 3);
      for(var x=hz.x+4; x<hz.x+hz.w-6; x+=15){
        var g = ctx.createLinearGradient(x, 0, x+11, 0);
        g.addColorStop(0,'#93aec7');
        g.addColorStop(0.34,'#5f7f9b');
        g.addColorStop(0.7,'#3a546c');
        g.addColorStop(1,'#223240');
        ctx.beginPath();
        ctx.moveTo(x, hz.y+10); ctx.lineTo(x+5.5, hz.y-2); ctx.lineTo(x+11, hz.y+10);
        ctx.closePath(); ctx.fillStyle = g; ctx.fill();
        ctx.strokeStyle = 'rgba(6,12,18,0.5)'; ctx.lineWidth = 0.8; ctx.stroke();
        ctx.fillStyle = 'rgba(255,120,90,0.85)';
        ctx.beginPath();
        ctx.moveTo(x+4.2, hz.y+1); ctx.lineTo(x+5.5, hz.y-2); ctx.lineTo(x+6.8, hz.y+1);
        ctx.closePath(); ctx.fill();
      }
      for(var bx=hz.x+9; bx<hz.x+hz.w-4; bx+=27) boltAt(bx, hz.y+14, 1.5);
    } else if(hz.kind === 'crusher'){
      var railBot = hz.top + hz.travel + hz.h + 8;
      /* 两侧导轨 */
      for(var sde=0;sde<2;sde++){
        var gx2 = sde ? hz.x + hz.w + 1 : hz.x - 7;
        metalFace(gx2, -10, 6, railBot + 10, {seam: 0});
        ctx.fillStyle = 'rgba(160,196,226,0.16)';
        ctx.fillRect(gx2, -10, 1.2, railBot + 10);
        for(var ry=-2; ry<railBot-8; ry+=30) boltAt(gx2+3, ry, 1.4);
      }
      /* 液压杆与液压缸 */
      var rx2 = hz.x + hz.w/2;
      var rod = ctx.createLinearGradient(rx2-7, 0, rx2+7, 0);
      rod.addColorStop(0,'#1d2b39'); rod.addColorStop(0.4,'#b9d2e4');
      rod.addColorStop(0.62,'#8fb0c8'); rod.addColorStop(1,'#182634');
      ctx.fillStyle = rod;
      ctx.fillRect(rx2-7, 4, 14, Math.max(0, hz.y-4));
      metalFace(rx2-17, 6, 34, 52, {seam: 0});
      metalTop(rx2-17, 4, 34, 3);
      for(var hy=18; hy<56; hy+=10){ ctx.fillStyle='rgba(6,12,18,0.35)'; ctx.fillRect(rx2-17, hy, 34, 1); }
      boltAt(rx2-13, 12, 1.5); boltAt(rx2+13, 12, 1.5);
      /* 冲压块 */
      metalFace(hz.x, hz.y, hz.w, hz.h, {seam: 0});
      metalTop(hz.x, hz.y, hz.w, 5);
      drawStripe(hz.x + 4, hz.y + 8, hz.w - 8);
      var rgd = ctx.createLinearGradient(0, hz.y + hz.h, 0, hz.y + hz.h + 10);
      rgd.addColorStop(0, 'rgba(0,0,0,0.35)'); rgd.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rgd; ctx.fillRect(hz.x, hz.y + hz.h, hz.w, 10);
      for(var s2=hz.x+6;s2<hz.x+hz.w-6;s2+=12){
        var tg = ctx.createLinearGradient(s2,0,s2+12,0);
        tg.addColorStop(0,'#93b0c8'); tg.addColorStop(0.55,'#5b7a94'); tg.addColorStop(1,'#2a3d4e');
        ctx.beginPath();
        ctx.moveTo(s2, hz.y+hz.h); ctx.lineTo(s2+6, hz.y+hz.h+9); ctx.lineTo(s2+12, hz.y+hz.h);
        ctx.closePath(); ctx.fillStyle = tg; ctx.fill();
        ctx.strokeStyle = 'rgba(6,12,18,0.4)'; ctx.lineWidth = 0.7; ctx.stroke();
      }
    } else if(hz.kind === 'laser'){
      for(var sde=0;sde<2;sde++){
        var ey = sde ? GY - 18 : hz.y - 16;
        metalFace(hz.x-11, ey, hz.w+22, 18, {seam: 0});
        metalTop(hz.x-11, ey-2, hz.w+22, 3);
        boltAt(hz.x-6, ey+9, 1.6); boltAt(hz.x+hz.w+6, ey+9, 1.6);
        var lenseY = sde ? ey + 18 : ey;
        var lr = ctx.createRadialGradient(hz.x+hz.w/2, lenseY, 1, hz.x+hz.w/2, lenseY, 8);
        lr.addColorStop(0, hz.on ? 'rgba(255,240,245,0.95)' : (hz.warn ? 'rgba(255,150,180,0.85)' : 'rgba(120,40,55,0.6)'));
        lr.addColorStop(1, 'rgba(255,80,110,0)');
        ctx.fillStyle = lr;
        ctx.beginPath(); ctx.arc(hz.x+hz.w/2, lenseY, 8, 0, TAU); ctx.fill();
      }
      if(hz.on){
        var lg = ctx.createLinearGradient(hz.x,0,hz.x+hz.w,0);
        lg.addColorStop(0,'rgba(255,80,110,0.05)');
        lg.addColorStop(0.5,'rgba(255,150,180,0.85)');
        lg.addColorStop(1,'rgba(255,80,110,0.05)');
        ctx.fillStyle = lg; ctx.fillRect(hz.x-4,hz.y,hz.w+8,hz.h);
        ctx.fillStyle = 'rgba(255,240,245,0.9)';
        ctx.fillRect(hz.x+hz.w/2-1.5,hz.y,3,hz.h);
      } else if(hz.warn){
        var a2 = (hz.t%12<6)?0.5:0.15;
        ctx.fillStyle = 'rgba(255,110,140,' + a2 + ')';
        ctx.fillRect(hz.x+hz.w/2-1,hz.y,2,hz.h);
      }
    } else if(hz.kind === 'wave'){
      var alpha = clamp(hz.life/60,0,1);
      ctx.save();
      ctx.globalAlpha = alpha;
      softGlow(hz.x+hz.w/2, GY-18, 32, 'rgba(255,150,60,0.3)');
      var wg = ctx.createLinearGradient(0, GY-42, 0, GY);
      wg.addColorStop(0,'rgba(255,214,120,0)'); wg.addColorStop(1,'rgba(255,140,50,0.9)');
      ctx.strokeStyle = wg; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(hz.x+hz.w/2, GY, 26, Math.PI, TAU); ctx.stroke();
      ctx.restore();
    }
  }
}

function drawItems(){
  for(var i=0;i<items.length;i++){
    var it = items[i];
    var bob = Math.sin(tick*0.06+it.t*2)*2.5;
    var cx = it.x+it.w/2, cy = it.y+it.h/2+bob;
    if(it.type === 'energy'){
      var a = 0.55+Math.sin(tick*0.1+it.t)*0.25;
      glowCircle(cx,cy,13,'rgba(80,240,255,' + (a*0.32) + ')');
      ctx.save(); ctx.translate(cx,cy); ctx.rotate(tick*0.02+it.t);
      ctx.beginPath(); ctx.moveTo(0,-8); ctx.lineTo(6.5,0); ctx.lineTo(0,8); ctx.lineTo(-6.5,0);
      ctx.closePath(); ctx.fillStyle = '#3fd8ff'; ctx.fill();
      ctx.strokeStyle = 'rgba(220,255,255,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
      glowCircle(cx,cy,3,'#e8ffff',0.9);
    } else if(it.type === 'repair'){
      glowCircle(cx,cy,15,'rgba(120,255,170,0.22)');
      ctx.fillStyle = '#1d4a36'; rrect(it.x,it.y+bob,it.w,it.h,4); ctx.fill();
      ctx.strokeStyle = 'rgba(150,255,190,0.7)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#8bffb0';
      ctx.fillRect(cx-1.6,cy-6,3.2,12); ctx.fillRect(cx-6,cy-1.6,12,3.2);
    } else if(it.type === 'gear'){
      var gg = it.gear;
      var gri = gg ? gg.rarity : (it.rarity || 0);
      var grr = RARITY[gri] || RARITY[0];
      var gtint = RAR_GEAR_COL[gri] || RAR_GEAR_COL[0];
      var gbetter = gg ? gearPower(gg) > gearPower(run.gear[gg.slot]) : false;
      glowCircle(cx,cy,20,'rgba(200,160,255,0.20)');
      ctx.save(); ctx.translate(cx,cy); ctx.rotate(Math.sin(tick*0.05)*0.2);
      ctx.fillStyle = '#20202a'; rrect(-12,-12,24,24,5); ctx.fill();
      ctx.strokeStyle = gtint; ctx.lineWidth = 2; ctx.stroke();
      ctx.fillStyle = gtint;
      ctx.fillRect(-7,-2,14,4); ctx.fillRect(-2,-7,4,14);
      ctx.restore();
      ctx.font = '700 8px "Microsoft YaHei","Segoe UI",sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = gtint;
      ctx.fillText((gbetter ? '↑ ' : '') + (gg ? gearSlotName(gg) : '装备') + ' · ' + grr.n, cx, cy-22);
      ctx.font = '600 8px "Microsoft YaHei",sans-serif'; ctx.fillStyle = 'rgba(225,235,245,0.8)';
      if(gg) ctx.fillText(gg.name.slice(0,10), cx, cy+27);
      ctx.textAlign = 'left';
    } else if(it.type === 'weapon'){
      glowCircle(cx,cy,22,'rgba(255,209,102,0.18)');
      ctx.save(); ctx.translate(cx,cy); ctx.rotate(Math.sin(tick*0.06)*0.16);
      ctx.fillStyle = '#2a1f12'; rrect(-11,-11,22,22,5); ctx.fill();
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(-6,-2,12,3.4); ctx.fillRect(2,-5,3,4); ctx.fillRect(-6,1.4,4,4);
      ctx.restore();
      ctx.font = '700 8px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = '#ffe9a8';
      ctx.fillText('ARMS', cx, cy+20); ctx.textAlign = 'left';
    } else if(it.type === 'part'){
      var pko = PART_KINDS[it.part] || PART_KINDS.thruster;
      glowCircle(cx,cy,18,pko.soft);
      ctx.save(); ctx.translate(cx,cy); ctx.rotate(Math.sin(tick*0.07)*0.3);
      ctx.fillStyle = '#18262e'; rrect(-9,-9,18,18,4); ctx.fill();
      ctx.strokeStyle = pko.c; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.fillStyle = pko.c; ctx.fillRect(-5,-5,10,10);
      ctx.fillStyle = '#0c151c'; ctx.fillRect(-2,-2,4,4);
      ctx.restore();
      ctx.font = '700 8px "Segoe UI","Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = pko.c;
      ctx.fillText('PART', cx, cy+20); ctx.textAlign = 'left';
    }
  }
}

function drawTraps(){
  for(var i=0;i<traps.length;i++){
    var t = traps[i];
    if(t.dead && t.phase <= 0) continue;
    var cx = t.x, base = GY;
    ctx.save();
    if(t.dead){ ctx.globalAlpha = Math.max(0, t.phase/30); t.phase--; }
    if(t.kind === 'barrel'){
      ctx.fillStyle = 'rgba(0,0,0,0.42)';
      ctx.beginPath(); ctx.ellipse(cx, base, 17, 4.2, 0, 0, TAU); ctx.fill();
      var bg = ctx.createLinearGradient(cx-14, 0, cx+14, 0);
      bg.addColorStop(0, '#35170f');
      bg.addColorStop(0.18, '#7b3626');
      bg.addColorStop(0.42, '#a24c33');
      bg.addColorStop(0.72, '#6b2e20');
      bg.addColorStop(1, '#28110b');
      ctx.fillStyle = bg; ctx.fillRect(cx-14, base-46, 28, 46);
      var tg = ctx.createRadialGradient(cx-4, base-48, 1, cx, base-47, 16);
      tg.addColorStop(0, '#b06a4a'); tg.addColorStop(0.6, '#7a3726'); tg.addColorStop(1, '#3a180f');
      ctx.fillStyle = tg;
      ctx.beginPath(); ctx.ellipse(cx, base-46, 14, 4.5, 0, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(240,190,150,0.28)'; ctx.lineWidth = 1; ctx.stroke();
      for(var ri=0; ri<3; ri++){
        var ry = base-40 + ri*13;
        ctx.fillStyle = 'rgba(255,196,150,0.16)'; ctx.fillRect(cx-14, ry, 28, 1.4);
        ctx.fillStyle = 'rgba(20,8,4,0.38)'; ctx.fillRect(cx-14, ry+1.4, 28, 1);
      }
      ctx.save();
      ctx.beginPath(); ctx.rect(cx-14, base-34, 28, 8); ctx.clip();
      ctx.fillStyle = '#0d1319'; ctx.fillRect(cx-14, base-34, 28, 8);
      for(var hi=-10; hi<32; hi+=9){
        ctx.fillStyle = 'rgba(255,196,74,0.92)';
        ctx.beginPath();
        ctx.moveTo(cx-14+hi, base-26); ctx.lineTo(cx-14+hi+5, base-34);
        ctx.lineTo(cx-14+hi+9, base-34); ctx.lineTo(cx-14+hi+4, base-26);
        ctx.closePath(); ctx.fill();
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(30,12,6,0.4)';
      ctx.beginPath(); ctx.ellipse(cx+6, base-12, 6, 9, 0.2, 0, TAU); ctx.fill();
      ctx.fillStyle = '#241810'; rrect(cx-4, base-51, 8, 6, 2); ctx.fill();
      var blink = (tick + t.t) % 60 < 30;
      if(blink) softGlow(cx, base-53, 11, 'rgba(255,120,60,0.5)');
      ctx.beginPath(); ctx.arc(cx, base-50, 2.2, 0, TAU);
      ctx.fillStyle = blink ? '#ff8a3d' : '#5a2a18'; ctx.fill();
      ctx.font = '700 7px "Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,220,170,0.75)';
      ctx.fillText('FUEL', cx, base-29);
    } else if(t.kind === 'valve'){
      ctx.fillStyle = 'rgba(0,0,0,0.35)';
      ctx.beginPath(); ctx.ellipse(cx, base, 14, 3.6, 0, 0, TAU); ctx.fill();
      var pipe = ctx.createLinearGradient(cx-5, 0, cx+5, 0);
      pipe.addColorStop(0, '#1e2d3a'); pipe.addColorStop(0.38, '#8fb0c4');
      pipe.addColorStop(0.62, '#5d7c93'); pipe.addColorStop(1, '#182634');
      ctx.fillStyle = pipe; ctx.fillRect(cx-5, base-40, 10, 40);
      for(var fi=0; fi<2; fi++){
        var fy = base-38 + fi*26;
        metalFace(cx-11, fy, 22, 5, {seam: 0});
        boltAt(cx-8, fy+2.5, 1.2); boltAt(cx+8, fy+2.5, 1.2);
      }
      metalFace(cx-15, base-58, 30, 22, {seam: 0});
      metalTop(cx-15, base-60, 30, 2.6);
      boltAt(cx-11, base-53, 1.4); boltAt(cx+11, base-53, 1.4);
      ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(cx, base-47, 9, 0, TAU); ctx.stroke();
      ctx.lineWidth = 1.6;
      for(var sp=0; sp<3; sp++){
        var a3 = sp / 3 * Math.PI;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a3)*9, base-47 - Math.sin(a3)*9);
        ctx.lineTo(cx + Math.cos(a3)*9, base-47 + Math.sin(a3)*9);
        ctx.stroke();
      }
      ctx.fillStyle = '#ff5964';
      ctx.beginPath(); ctx.arc(cx, base-47, 2.4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#0c1620';
      ctx.beginPath(); ctx.arc(cx+18, base-54, 4.6, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(140,220,255,0.6)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx+18, base-54, 4.6, 0, TAU); ctx.stroke();
      if(!t.dead && t.t%90 < 12){
        ctx.globalAlpha *= 0.35;
        softGlow(cx, base-64, 15, 'rgba(216,244,255,0.9)');
        ctx.globalAlpha = 1;
      }
    } else {
      /* 顶部导轨 */
      metalFace(cx-46, base-170, 92, 10, {seam: 0});
      metalTop(cx-46, base-172, 92, 3);
      boltAt(cx-38, base-162, 1.6); boltAt(cx+38, base-162, 1.6);
      /* 滑轮 */
      var pr = ctx.createRadialGradient(cx-2, base-153, 1, cx, base-152, 7);
      pr.addColorStop(0, '#c8dcea'); pr.addColorStop(1, '#3a4f62');
      ctx.fillStyle = pr;
      ctx.beginPath(); ctx.arc(cx, base-152, 6.5, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(10,16,22,0.6)'; ctx.lineWidth = 1; ctx.stroke();
      /* 链条 */
      for(var cy2 = base-144; cy2 < base-80; cy2 += 9){
        ctx.strokeStyle = 'rgba(158,190,214,' + (((cy2|0) % 18) ? 0.42 : 0.66) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(cx, cy2, 2.4, 3.6, 0, 0, TAU); ctx.stroke();
      }
      /* 夹具本体 */
      metalFace(cx-15, base-78, 30, 34, {seam: 0});
      metalTop(cx-16, base-80, 32, 3);
      boltAt(cx-11, base-72, 1.5); boltAt(cx+11, base-72, 1.5);
      ctx.strokeStyle = '#9dbdd6'; ctx.lineWidth = 3;
      for(var sde=0; sde<2; sde++){
        ctx.beginPath();
        ctx.moveTo(cx + (sde?12:-12), base-44);
        ctx.lineTo(cx + (sde?17:-17), base-34);
        ctx.lineTo(cx + (sde?11:-11), base-28);
        ctx.stroke();
      }
      var stOn = t.armed > 0 ? '#ffb347' : '#8bffb0';
      if(t.armed > 0) softGlow(cx, base-62, 12, 'rgba(255,170,70,0.5)');
      ctx.beginPath(); ctx.arc(cx, base-62, 3, 0, TAU); ctx.fillStyle = stOn; ctx.fill();
    }
    if(!t.dead){
      ctx.fillStyle = 'rgba(0,0,0,0.42)'; rrect(cx-18, base-64, 36, 4, 2); ctx.fill();
      ctx.fillStyle = '#ffb347'; rrect(cx-18, base-64, 36*(t.hp/t.maxHp), 4, 2); ctx.fill();
      ctx.font = '600 8px "Microsoft YaHei",sans-serif';
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(190,230,255,0.65)';
      ctx.fillText('可破坏', cx, base+12);
    }
    ctx.restore();
  }
}

function drawSentry(e){
  var flash = e.flash > 0;
  ctx.save(); ctx.translate(e.x+e.w/2, e.y+e.h/2);
  for(var s=-1;s<=1;s+=2){
    for(var i=0;i<3;i++){
      var ph = e.anim+i*1.1+(s>0?Math.PI:0);
      var kx = s*(10+i*2.6), ky = 2+Math.sin(ph)*2.4;
      var fx = kx+s*5, fy = 12+Math.sin(ph+0.7)*2;
      ctx.strokeStyle = flash?'#fff':'#24384a'; ctx.lineWidth = 3.2; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s*4,0); ctx.lineTo(kx,ky); ctx.lineTo(fx,fy); ctx.stroke();
      ctx.strokeStyle = flash?'#fff':'#41607a'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(s*4,-0.6); ctx.lineTo(kx,ky-0.6); ctx.stroke();
      ctx.fillStyle = flash?'#fff':'#6e93ad';
      ctx.beginPath(); ctx.arc(kx,ky,1.8,0,TAU); ctx.fill();
      ctx.fillStyle = 'rgba(180,235,255,0.6)';
      ctx.beginPath(); ctx.arc(kx,ky,0.7,0,TAU); ctx.fill();
    }
  }
  var bodyG = ctx.createLinearGradient(-16,-10,14,10);
  bodyG.addColorStop(0,'#4d6c88'); bodyG.addColorStop(0.5,'#31495e'); bodyG.addColorStop(1,'#162736');
  ctx.fillStyle = flash?'#fff':bodyG;
  ctx.beginPath(); ctx.ellipse(0,0,16,11.5,0,0,TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,24,0.5)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.ellipse(0,0,12,8.4,0,Math.PI*0.1,Math.PI*0.9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-12,-6); ctx.lineTo(-6,-2); ctx.moveTo(12,-6); ctx.lineTo(6,-2); ctx.stroke();
  ctx.fillStyle = flash?'#fff':'#48677f';
  ctx.beginPath(); ctx.ellipse(0,-3.4,12,6.2,0,Math.PI,TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(190,240,255,0.35)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.ellipse(0,-3.4,11.4,5.6,0,Math.PI*1.1,Math.PI*1.9); ctx.stroke();
  ctx.fillStyle = '#0a141c'; rrect(-7,-4,14,8,3.6); ctx.fill();
  glowCircle(0,0,4.6,'rgba(255,80,100,0.35)',0.7);
  glowCircle(0,0,2.6, flash?'#fff':'#ff5964',0.95);
  glowCircle(0,0,1, '#ffd6da',0.95);
  ctx.restore();
}function drawDrone(e){
  var flash = e.flash > 0;
  ctx.save(); ctx.translate(e.x+e.w/2, e.y+e.h/2);
  var wobble = Math.sin(e.t*0.16)*2;
  for(var wi=0;wi<2;wi++){
    var dir = wi?1:-1;
    ctx.globalAlpha = 0.22; ctx.strokeStyle = flash?'#fff':'#7fd8ff'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(dir*9,-13,10.5,3+Math.abs(Math.sin(e.t*0.5+wi))*1.8,0,0,TAU); ctx.stroke();
    ctx.globalAlpha = 0.1;
    ctx.beginPath(); ctx.ellipse(dir*9,-13,12,4.6,0,0,TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  var bodyG = ctx.createLinearGradient(-14,-10,12,10);
  bodyG.addColorStop(0,'#4f718c'); bodyG.addColorStop(0.55,'#335064'); bodyG.addColorStop(1,'#142430');
  ctx.fillStyle = flash?'#fff':bodyG;
  ctx.beginPath(); ctx.ellipse(0,0,15,11,0,0,TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,24,0.5)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.ellipse(0,0,11.4,8,0,0,TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-11,2); ctx.lineTo(11,2); ctx.stroke();
  ctx.fillStyle = flash?'#fff':'#5a7f9c';
  ctx.beginPath(); ctx.ellipse(0,-3.6,11.6,6.4,0,Math.PI,TAU); ctx.fill();
  ctx.fillStyle = 'rgba(200,245,255,0.3)';
  ctx.beginPath(); ctx.ellipse(-3,-6.4,5,2.2,0,Math.PI,TAU); ctx.fill();
  ctx.fillStyle = '#0b1723'; rrect(-8,-2.6+wobble*0.2,16,5.6,2.4); ctx.fill();
  glowCircle(0,0+wobble*0.2,2.8, flash?'#fff':'#ff5964',0.95);
  glowCircle(0.6,0+wobble*0.2,1.1,'#ffd6da',0.9);
  ctx.fillStyle = 'rgba(120,235,255,0.35)';
  ctx.beginPath(); ctx.ellipse(0,10,6,1.8,0,0,TAU); ctx.fill();
  ctx.restore();
}function drawTurret(e){
  var flash = e.flash > 0;
  ctx.save(); ctx.translate(e.x+e.w/2, e.y+e.h);
  var baseG = ctx.createLinearGradient(0,-16,0,0);
  baseG.addColorStop(0,'#3d5a73'); baseG.addColorStop(1,'#1a2a38');
  ctx.fillStyle = flash?'#fff':baseG;
  ctx.beginPath(); ctx.moveTo(-18,0); ctx.lineTo(-13,-13); ctx.lineTo(13,-13); ctx.lineTo(18,0); ctx.closePath(); ctx.fill();
  ctx.fillStyle = flash?'#fff':'#22384a';
  ctx.beginPath(); ctx.moveTo(-14,-1); ctx.lineTo(-11,-10); ctx.lineTo(11,-10); ctx.lineTo(14,-1); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,170,90,0.55)';
  ctx.fillRect(-12,-6,5,1.2); ctx.fillRect(-5.5,-6,5,1.2); ctx.fillRect(1,-6,5,1.2); ctx.fillRect(7.5,-6,5,1.2);
  ctx.strokeStyle = '#6f93ad'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-9,-10); ctx.lineTo(-7,-14); ctx.moveTo(9,-10); ctx.lineTo(7,-14); ctx.stroke();
  var turG = ctx.createRadialGradient(-4,-20,2,0,-18,15);
  turG.addColorStop(0,'#5a7c98'); turG.addColorStop(1,'#1b2d3c');
  ctx.fillStyle = flash?'#fff':turG;
  ctx.beginPath(); ctx.arc(0,-18,13,Math.PI,TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,24,0.5)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.arc(0,-18,10,Math.PI,TAU); ctx.stroke();
  ctx.save(); ctx.translate(0,-18); ctx.rotate(e.aim);
  var barG = ctx.createLinearGradient(0,-5,0,5);
  barG.addColorStop(0,'#4a6a85'); barG.addColorStop(0.5,'#2c4356'); barG.addColorStop(1,'#172633');
  ctx.fillStyle = flash?'#fff':barG; rrect(0,-5,26,10,3); ctx.fill();
  ctx.fillStyle = '#0d1a24'; rrect(8,-3.4,14,6.8,2); ctx.fill();
  ctx.fillStyle = 'rgba(150,235,255,0.25)'; ctx.fillRect(2,-3.4,1,6.8);
  ctx.fillStyle = '#8fb4d6'; ctx.fillRect(22,-3,6,6);
  ctx.strokeStyle = 'rgba(255,160,90,0.8)'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(27,-2.6); ctx.lineTo(27,2.6); ctx.stroke();
  glowCircle(28,0,2.4,'rgba(255,140,80,0.6)');
  ctx.restore();
  glowCircle(0,-22,2.8, flash?'#fff':'#ff7a45',0.9);
  ctx.restore();
}function drawBomber(e){
  var flash = e.flash > 0;
  var blink = (e.t%40) < 20;
  ctx.save(); ctx.translate(e.x+e.w/2, e.y+e.h/2);
  var bg = ctx.createRadialGradient(-5,-6,2,0,0,15);
  bg.addColorStop(0,'#6a4144'); bg.addColorStop(0.55,'#3d2a2a'); bg.addColorStop(1,'#1a1113');
  ctx.fillStyle = flash?'#fff':bg;
  ctx.beginPath(); ctx.arc(0,0,13.5,0,TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.arc(0,0,9.4,0,TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-13,0); ctx.lineTo(13,0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0,-13); ctx.lineTo(0,13); ctx.stroke();
  ctx.fillStyle = 'rgba(255,180,180,0.16)';
  ctx.beginPath(); ctx.arc(-4,-5,5.2,0,TAU); ctx.fill();
  ctx.fillStyle = '#2a1418'; ctx.beginPath(); ctx.arc(0,0,6.2,0,TAU); ctx.fill();
  ctx.strokeStyle = blink?'rgba(255,90,100,0.75)':'rgba(120,60,70,0.4)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0,0,8.6,0,TAU); ctx.stroke();
  glowCircle(0,0,5.4, blink?'#ff5964':'#5a2530',0.9);
  glowCircle(0,0,2.2, blink?'#ffd0d4':'#7a3a42',0.95);
  ctx.strokeStyle = '#241618'; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-9,10); ctx.lineTo(-12,15); ctx.moveTo(9,10); ctx.lineTo(12,15); ctx.stroke();
  ctx.fillStyle = '#3a2528';
  rrect(-14,14,5,2.4,1); ctx.fill(); rrect(9,14,5,2.4,1); ctx.fill();
  ctx.restore();
}function drawShield(e){
  var flash = e.flash > 0;
  ctx.save(); ctx.translate(e.x+e.w/2, e.y+e.h/2);
  var dir = e.dir > 0 ? 1 : -1;
  ctx.fillStyle = flash?'#fff':'#22384a';
  rrect(-10,8,8,13,3); ctx.fill();
  rrect(2,8,8,13,3); ctx.fill();
  ctx.fillStyle = '#0d1a24';
  rrect(-11,18,9,3.4,1.4); ctx.fill();
  rrect(2,18,9,3.4,1.4); ctx.fill();
  var tg = ctx.createLinearGradient(-13,-20,13,10);
  tg.addColorStop(0,'#567a98'); tg.addColorStop(0.5,'#33485c'); tg.addColorStop(1,'#15232f');
  ctx.fillStyle = flash?'#fff':tg;
  rrect(-13,-19,26,30,7); ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,24,0.5)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-12,-9); ctx.lineTo(12,-9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-12,1); ctx.lineTo(12,1); ctx.stroke();
  ctx.fillStyle = 'rgba(190,235,255,0.14)'; rrect(-13,-19,26,6,5); ctx.fill();
  ctx.fillStyle = flash?'#fff':'#43607a';
  ctx.beginPath(); ctx.ellipse(-13,-15,6,6,-0.2,0,TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(13,-15,6,6,0.2,0,TAU); ctx.fill();
  ctx.fillStyle = flash?'#fff':'#2c4356';
  ctx.beginPath(); ctx.arc(0,-24,7.5,0,TAU); ctx.fill();
  ctx.fillStyle = '#0a1723'; rrect(-5,-27,10,5,2); ctx.fill();
  glowCircle(0,-24.5,2.2, flash?'#fff':'#7cf9ff',0.95);
  ctx.fillStyle = flash?'#fff':'#3a5064';
  rrect(dir*13-2,-12,5,14,2); ctx.fill();
  var sx = dir > 0 ? 15 : -22;
  var shG = ctx.createLinearGradient(sx,0,sx+7,0);
  shG.addColorStop(0,'rgba(120,210,255,0.12)');
  shG.addColorStop(0.5,'rgba(150,245,255,0.35)');
  shG.addColorStop(1,'rgba(200,255,255,0.18)');
  ctx.fillStyle = shG; rrect(sx,-22,7,42,3.4); ctx.fill();
  ctx.strokeStyle = 'rgba(170,245,255,0.8)'; ctx.lineWidth = 1.6;
  rrect(sx,-22,7,42,3.4); ctx.stroke();
  ctx.strokeStyle = 'rgba(200,255,255,0.35)'; ctx.lineWidth = 0.8;
  for(var hy=-18;hy<=18;hy+=8){
    ctx.beginPath(); ctx.moveTo(sx+1.2,hy); ctx.lineTo(sx+5.8,hy+3); ctx.lineTo(sx+5.8,hy+7); ctx.stroke();
  }
  glowCircle(sx+3.5,0,3,'rgba(120,240,255,0.35)',0.7);
  ctx.restore();
}function drawGunship(e){
  var flash = e.flash > 0;
  ctx.save(); ctx.translate(e.x+e.w/2, e.y+e.h/2);
  for(var wi=0;wi<2;wi++){
    var dx = wi ? 18 : -18;
    ctx.globalAlpha = 0.3; ctx.strokeStyle = flash?'#fff':'#ffd166'; ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(dx,-15,13,3+Math.abs(Math.sin(e.t*0.4+wi))*2,0,0,TAU); ctx.stroke();
    ctx.globalAlpha = 0.12;
    ctx.beginPath(); ctx.ellipse(dx,-15,15,5.4,0,0,TAU); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  var g = ctx.createLinearGradient(0,-16,0,12);
  g.addColorStop(0,'#4a6a86'); g.addColorStop(0.5,'#2f4557'); g.addColorStop(1,'#14222e');
  ctx.fillStyle = flash?'#fff':g;
  rrect(-32,-12,64,24,9); ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,24,0.5)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-28,0); ctx.lineTo(28,0); ctx.stroke();
  ctx.fillStyle = flash?'#fff':'#42627e'; rrect(-24,-15,48,13,6); ctx.fill();
  ctx.fillStyle = 'rgba(200,240,255,0.22)'; rrect(-22,-14.4,44,3.4,1.7); ctx.fill();
  ctx.fillStyle = '#0c1a26'; rrect(-14,-4,28,6,2.6); ctx.fill();
  glowCircle(-6,-1,2.6, flash?'#fff':'#ff5964',0.95);
  glowCircle(8,-1,2.6, flash?'#fff':'#ff5964',0.95);
  ctx.fillStyle = '#1b2d3c'; rrect(-30,2,10,4,1.6); ctx.fill(); rrect(20,2,10,4,1.6); ctx.fill();
  ctx.fillStyle = 'rgba(255,170,90,0.45)';
  ctx.beginPath(); ctx.ellipse(0,12,9,2.6,0,0,TAU); ctx.fill();
  ctx.fillStyle = 'rgba(255,220,160,0.7)';
  ctx.beginPath(); ctx.ellipse(0,12,4.5,1.4,0,0,TAU); ctx.fill();
  ctx.restore();
}function drawSniper(e){
  var flash = e.flash > 0;
  ctx.save(); ctx.translate(e.x+e.w/2, e.y+e.h/2);
  if(e.charge > 0){
    var a = Math.atan2((player.y+player.h/2)-(e.y+16),(player.x+player.w/2)-(e.x+e.w/2));
    ctx.globalAlpha = 0.25 + (e.charge%12<6?0.25:0);
    ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0,-7); ctx.lineTo(Math.cos(a)*900, Math.sin(a)*900-7); ctx.stroke();
    ctx.globalAlpha = 1;
    glowCircle(0,-7,5,'#ffe066',0.6);
  }
  ctx.fillStyle = flash?'#fff':'#1e2b38';
  rrect(-11,8,6,15,2); ctx.fill();
  rrect(5,8,6,15,2); ctx.fill();
  ctx.fillStyle = '#0c1720';
  rrect(-13,21,9,3,1); ctx.fill(); rrect(4,21,9,3,1); ctx.fill();
  var g = ctx.createLinearGradient(-9,-23,9,15);
  g.addColorStop(0,'#4a6478'); g.addColorStop(0.5,'#2c3b4a'); g.addColorStop(1,'#131f29');
  ctx.fillStyle = flash?'#fff':g; rrect(-9,-18,18,28,5); ctx.fill();
  ctx.strokeStyle = 'rgba(8,16,24,0.5)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(-8,-8); ctx.lineTo(8,-8); ctx.stroke();
  ctx.fillStyle = 'rgba(190,235,255,0.16)'; rrect(-9,-18,18,5,4); ctx.fill();
  ctx.fillStyle = '#0c1a24'; rrect(-3,-4,6,7,1.5); ctx.fill();
  glowCircle(0,-0.5,2.2,'rgba(255,224,102,0.8)',0.9);
  ctx.fillStyle = flash?'#fff':'#3d5266'; rrect(-7,-27,14,10,3.4); ctx.fill();
  ctx.fillStyle = '#101c26'; rrect(-5,-24.4,10,4,1.6); ctx.fill();
  glowCircle(0,-22.4,2.2, flash?'#fff':'#ffe066',0.95);
  ctx.strokeStyle = '#4a6478'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-8,-15); ctx.lineTo(-13,-9); ctx.moveTo(8,-15); ctx.lineTo(13,-9); ctx.stroke();
  ctx.save(); ctx.translate(0,-14);
  var ta = Math.atan2((player.y+player.h/2)-(e.y+16),(player.x+player.w/2)-(e.x+e.w/2));
  ctx.rotate(ta);
  ctx.fillStyle = flash?'#fff':'#33495c'; rrect(0,-3,34,6,2); ctx.fill();
  ctx.fillStyle = '#0d1a24'; rrect(20,-2,16,4,1.4); ctx.fill();
  ctx.fillStyle = '#ffe066'; rrect(33,-1.4,3,2.8,1); ctx.fill();
  ctx.strokeStyle = 'rgba(255,224,102,0.5)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(36,0); ctx.lineTo(42,0); ctx.stroke();
  ctx.restore();
  ctx.restore();
}function drawSpitter(e){
  var flash = e.flash > 0;
  ctx.save(); ctx.translate(e.x+e.w/2, e.y+e.h/2);
  ctx.strokeStyle = flash?'#fff':'#1d3f2c'; ctx.lineWidth = 2.6;
  for(var s=-1;s<=1;s+=2){
    for(var li=0;li<3;li++){
      var lx = s*(9+li*4), ly = 4+li*3;
      ctx.beginPath(); ctx.moveTo(s*5,2+li*3); ctx.lineTo(lx,ly); ctx.lineTo(lx+s*4,ly+7); ctx.stroke();
    }
  }
  var g = ctx.createLinearGradient(-16,-10,14,14);
  g.addColorStop(0,'#3f7a55'); g.addColorStop(0.5,'#26603f'); g.addColorStop(1,'#12301f');
  ctx.fillStyle = flash?'#fff':g;
  ctx.beginPath(); ctx.ellipse(0,2,17,12,0,0,TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(8,24,14,0.5)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.ellipse(0,2,13,8.4,0,0,TAU); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-16,2); ctx.lineTo(16,2); ctx.stroke();
  ctx.fillStyle = flash?'#fff':'#347049';
  ctx.beginPath(); ctx.ellipse(0,-5,12,8,0,Math.PI,TAU); ctx.fill();
  ctx.fillStyle = 'rgba(200,255,220,0.18)';
  ctx.beginPath(); ctx.ellipse(-4,-7,6,3.4,0,Math.PI,TAU); ctx.fill();
  var pulse = 0.6+Math.sin(tick*0.1)*0.3;
  ctx.globalAlpha = 0.7+pulse*0.2;
  ctx.fillStyle = '#8dffb8';
  ctx.beginPath(); ctx.arc(-5,-6,3.4,0,TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(3,-7,2.6,0,TAU); ctx.fill();
  ctx.globalAlpha = 1;
  glowCircle(-1,-6,5,'rgba(120,255,170,0.35)',0.7);
  ctx.fillStyle = flash?'#fff':'#1c3f2b'; rrect(13,-1,5,6,2); ctx.fill();
  glowCircle(17,2,2,'#8dffb8',0.8);
  var dp = (tick*0.08)%1;
  ctx.fillStyle = 'rgba(140,255,180,0.65)';
  ctx.beginPath(); ctx.ellipse(-5, 12+dp*5, 1.4, 2.4, 0, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.ellipse(6, 12+((dp+0.5)%1)*5, 1.1, 2.0, 0, 0, TAU); ctx.fill();
  ctx.restore();
}function drawOrbiter(e){
  var flash = e.flash > 0;
  ctx.save(); ctx.translate(e.x+e.w/2, e.y+e.h/2);
  ctx.save(); ctx.rotate(tick*0.12);
  ctx.strokeStyle = 'rgba(201,160,255,0.45)'; ctx.lineWidth = 2.6;
  ctx.beginPath(); ctx.arc(0,0,16,0,TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(230,200,255,0.85)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0,0,16,0.6,2.2); ctx.stroke();
  ctx.beginPath(); ctx.arc(0,0,16,3.4,4.6); ctx.stroke();
  for(var oi=0;oi<4;oi++){
    var oa = tick*0.12+oi*TAU/4;
    ctx.fillStyle = 'rgba(180,140,255,0.5)';
    ctx.beginPath(); ctx.arc(Math.cos(oa)*16,Math.sin(oa)*16,3.2,0,TAU); ctx.fill();
    ctx.fillStyle = 'rgba(235,210,255,0.9)';
    ctx.beginPath(); ctx.arc(Math.cos(oa)*16,Math.sin(oa)*16,1.8,0,TAU); ctx.fill();
  }
  ctx.restore();
  ctx.save(); ctx.rotate(-tick*0.18);
  ctx.strokeStyle = 'rgba(220,190,255,0.35)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(0,0,11.5,0.4,2.8); ctx.stroke();
  ctx.restore();
  var cg = ctx.createRadialGradient(-2,-2,1,0,0,9);
  cg.addColorStop(0,'#c9a0ff'); cg.addColorStop(0.6,'#5a3a80'); cg.addColorStop(1,'#241734');
  ctx.fillStyle = flash?'#fff':cg;
  ctx.beginPath(); ctx.arc(0,0,8,0,TAU); ctx.fill();
  glowCircle(0,0,4.2, flash?'#fff':'#c9a0ff',0.9);
  glowCircle(0,0,1.6,'#f0e0ff',0.95);
  ctx.restore();
}function drawEliteMark(e){
  var af = ELITE_AFFIX[e.affix] || ELITE_AFFIX.rage;
  var cx = e.x + e.w/2, by = e.y + e.h;
  ctx.save();
  ctx.globalAlpha = 0.28 + Math.sin(tick*0.08)*0.12;
  ctx.strokeStyle = af.c; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.ellipse(cx, by+2, e.w*0.62, 7, 0, 0, TAU); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = af.c;
  for(var i=0;i<3;i++){
    var bx = cx - 11 + i*11;
    ctx.beginPath(); ctx.moveTo(bx-4, e.y-2); ctx.lineTo(bx, e.y-11); ctx.lineTo(bx+4, e.y-2); ctx.closePath(); ctx.fill();
  }
  ctx.font = '700 8.5px "Microsoft YaHei",sans-serif';
  ctx.textAlign = 'center'; ctx.fillStyle = af.c;
  ctx.fillText(af.n, cx, e.y-14);
  ctx.textAlign = 'left';
  ctx.restore();
}
function drawEnemies(){
  for(var i=0;i<enemies.length;i++){
    var e = enemies[i];
    if(e.elite) drawEliteMark(e);
    if(e.type === 'sentry') drawSentry(e);
    else if(e.type === 'drone') drawDrone(e);
    else if(e.type === 'turret') drawTurret(e);
    else if(e.type === 'bomber') drawBomber(e);
    else if(e.type === 'shield') drawShield(e);
    else if(e.type === 'gunship') drawGunship(e);
    else if(e.type === 'sniper') drawSniper(e);
    else if(e.type === 'spitter') drawSpitter(e);
    else if(e.type === 'orbiter') drawOrbiter(e);
  }
}

function drawBossPress(b){
  var flash = b.flash>0, dead = b.dead, press = b.press||0;
  var BW = b.w, BH = b.h;
  ctx.save(); ctx.translate(b.x+BW/2, b.y+BH);

  /* 接地阴影 */
  ctx.fillStyle = rg(0,0,BW*0.60,'rgba(0,0,0,.55)','rgba(0,0,0,.28)','rgba(0,0,0,0)');
  ctx.beginPath(); ctx.ellipse(0,1,BW*0.60,15,0,0,TAU); ctx.fill();

  /* ---- 履带 ---- */
  for(var t=0;t<2;t++){
    var sx = t ? BW*0.04 : -BW*0.54, tw = BW*0.50;
    vplate(sx,-42,tw,42,10, dead?'#2a3542':'#42596d', dead?'#1d2833':'#2d3f51', '#121a22', 'rgba(120,160,190,.35)');
    ctx.save(); rrect(sx+2,-40,tw-4,38,9); ctx.clip();
    ctx.fillStyle = dead?'#1d2731':'#243446';
    ctx.fillRect(sx+2,-40,tw-4,38);
    for(var k=0;k<16;k++){
      var px = sx+2+((k*8+tick*0.9)%(tw+8))-4;
      ctx.fillStyle = 'rgba(5,10,16,.55)'; ctx.fillRect(px,-40,1.6,38);
      vplate(px+1.6,-38,2.4,9,0.6, dead?'#48596a':'#6a89a5', dead?'#334250':'#41607c', '#1a242e');
      vplate(px+1.6,-12,2.4,9,0.6, dead?'#48596a':'#6a89a5', dead?'#334250':'#41607c', '#1a242e');
    }
    ctx.restore();
    for(var i=0;i<4;i++){
      var wx = sx+tw*(0.15+i*0.235);
      ctx.beginPath(); ctx.arc(wx,-21,10,0,TAU);
      ctx.fillStyle = rg(wx-2.6,-25,12, dead?'#5a6a78':'#7d9db6', dead?'#2b3a47':'#33505f', '#0d151c');
      ctx.fill();
      ctx.strokeStyle='rgba(6,12,18,.62)'; ctx.lineWidth=1.2; ctx.stroke();
      ctx.beginPath(); ctx.arc(wx,-21,3.4,0,TAU);
      ctx.fillStyle = dead?'#33414d':'#4f6d8a'; ctx.fill();
      ctx.fillStyle='rgba(225,248,255,.35)';
      ctx.beginPath(); ctx.arc(wx-2.4,-24,1.7,0,TAU); ctx.fill();
    }
    vplate(sx-2,-47,tw+4,8,3, dead?'#3a4a58':'#5b7a96', dead?'#26333f':'#3a526c', '#141d26', 'rgba(130,170,200,.35)');
    for(var hs2=0;hs2<7;hs2++){
      ctx.fillStyle = hs2%2 ? 'rgba(255,186,80,.55)' : 'rgba(12,20,28,.55)';
      ctx.fillRect(sx+2+hs2*((tw-6)/7), -46, (tw-6)/7-2, 6);
    }
    rimTop(sx-2,-47,tw+4,8,3,'rgba(215,245,255,.3)');
  }

  /* ---- 平台 ---- */
  vplate(-BW*0.46,-58,BW*0.92,14,4, dead?'#3a4a58':'#56748f', dead?'#26333f':'#3a526c','#141d26','rgba(130,170,200,.32)');
  rimTop(-BW*0.46,-58,BW*0.92,14,4);

  /* ---- 立柱 ---- */
  for(var s2=0;s2<2;s2++){
    var cx = (s2?1:-1)*BW*0.30;
    vplate(cx-12,-BH*0.90,24,BH*0.50,5, dead?'#3c4c5a':'#58748e', dead?'#26333f':'#3a5068', '#111a23', 'rgba(130,170,200,.4)');
    rimTop(cx-12,-BH*0.90,24,BH*0.50,5);
    ctx.fillStyle = 'rgba(6,12,18,.5)';
    rrect(cx-6,-BH*0.87,12,BH*0.34,4); ctx.fill();
    ctx.fillStyle = lg3(cx-4,-BH*0.86,cx+4,-BH*0.55,'#bfeafc','#7fb2d6','#46708c');
    rrect(cx-4,-BH*0.85,8,BH*0.30,3); ctx.fill();
    for(var hz=0;hz<3;hz++){
      ctx.fillStyle = 'rgba(255,180,70,.5)';
      ctx.fillRect(cx-10,-BH*0.74+hz*22,20,4);
      ctx.fillStyle = 'rgba(255,235,200,.25)';
      ctx.fillRect(cx-10,-BH*0.74+hz*22,20,1.4);
    }
    /* 柱顶灯罩 */
    ctx.beginPath(); ctx.arc(cx,-BH*0.92,6.4,0,TAU);
    ctx.fillStyle = rg(cx-2,-BH*0.94,8,'rgba(255,235,190,.45)','rgba(255,200,120,.12)','rgba(0,0,0,0)');
    ctx.fill();
  }

  /* ---- 顶梁 ---- */
  vplate(-BW*0.44,-BH*0.97,BW*0.88,22,7, dead?'#455362':'#607d97', dead?'#2b3b4a':'#3d5570', '#101922', 'rgba(140,180,210,.4)');
  rimTop(-BW*0.44,-BH*0.97,BW*0.88,22,7,'rgba(225,250,255,.35)');
  for(var rv=0;rv<9;rv++){
    var rx2 = -BW*0.38+rv*(BW*0.76/8);
    ctx.beginPath(); ctx.arc(rx2,-BH*0.97+9,1.9,0,TAU);
    ctx.fillStyle = '#0d1822'; ctx.fill();
    ctx.beginPath(); ctx.arc(rx2-0.6,-BH*0.97+8.4,1.1,0,TAU);
    ctx.fillStyle = 'rgba(200,235,255,.45)'; ctx.fill();
  }
  ctx.strokeStyle = 'rgba(8,16,24,.5)'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-BW*0.30,-BH*0.74); ctx.lineTo(0,-BH*0.55); ctx.lineTo(BW*0.30,-BH*0.74);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(150,195,225,.30)'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-BW*0.30,-BH*0.745); ctx.lineTo(0,-BH*0.556); ctx.lineTo(BW*0.30,-BH*0.745);
  ctx.stroke();

  /* ---- 冲压机构 ---- */
  var plateY = -BH*0.34 + press;
  ctx.strokeStyle = '#0b131a'; ctx.lineWidth = 18;
  ctx.beginPath(); ctx.moveTo(0,-BH*0.80); ctx.lineTo(0,plateY-16); ctx.stroke();
  ctx.strokeStyle = lg3(-7,0,7,0, dead?'#5d7180':'#b7e2f8', dead?'#3a4a58':'#6f9ed6', '#2c4252');
  ctx.lineWidth = 11;
  ctx.beginPath(); ctx.moveTo(0,-BH*0.78); ctx.lineTo(0,plateY-14); ctx.stroke();
  ctx.strokeStyle = 'rgba(235,252,255,.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-3,-BH*0.78); ctx.lineTo(-3,plateY-14); ctx.stroke();
  for(var pr=0;pr<3;pr++){
    var ry = -BH*0.70 + pr*16;
    vplate(-13,ry,26,7,3, dead?'#4d5c6b':'#6d8ba6', dead?'#33424f':'#48627b', '#1a242e');
    rimTop(-13,ry,26,7,3);
  }
  for(var hp=0;hp<2;hp++){
    var hpx = (hp?1:-1)*BW*0.20;
    ctx.strokeStyle = 'rgba(6,12,18,.6)'; ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(hpx,-BH*0.66);
    ctx.quadraticCurveTo(hpx+(hp?18:-18),-BH*0.5, hpx+(hp?6:-6), plateY-20);
    ctx.stroke();
    ctx.strokeStyle = dead?'rgba(110,130,145,.4)':'rgba(96,128,155,.75)'; ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(hpx,-BH*0.66);
    ctx.quadraticCurveTo(hpx+(hp?18:-18),-BH*0.5, hpx+(hp?6:-6), plateY-20);
    ctx.stroke();
  }
  for(var gd=0;gd<2;gd++){
    var gx = (gd?1:-1)*BW*0.26;
    ctx.fillStyle = 'rgba(7,13,19,.75)'; ctx.fillRect(gx-2.8,-BH*0.58,5.6,BH*0.26);
    for(var rr=0;rr<3;rr++){
      ctx.beginPath(); ctx.arc(gx,-BH*0.56+rr*13+press*0.2,3.2,0,TAU);
      ctx.fillStyle = rg(gx-1,-BH*0.56+rr*13-1,4,'#8fb2cd','#4a657c','#1a242e'); ctx.fill();
    }
  }

  /* ---- 压板 ---- */
  vplate(-BW*0.37,plateY,BW*0.74,26,5, flash?'#fff':(dead?'#26333f':'#5b7893'), flash?'#fff':(dead?'#1e2a35':'#3c5269'), flash?'#fff':'#141d26', 'rgba(150,190,220,.45)');
  rimTop(-BW*0.37,plateY,BW*0.74,26,5,'rgba(230,252,255,.4)');
  for(var hs=0;hs<9;hs++){
    ctx.fillStyle = hs%2 ? 'rgba(255,186,80,.55)' : 'rgba(16,24,32,.5)';
    ctx.fillRect(-BW*0.34+hs*11, plateY+3, 9, 19);
  }
  for(var te=0;te<7;te++){
    var tx = -BW*0.32 + te*(BW*0.64/6);
    ctx.beginPath(); ctx.moveTo(tx-5, plateY+26); ctx.lineTo(tx+5, plateY+26); ctx.lineTo(tx, plateY+36); ctx.closePath();
    ctx.fillStyle = lg3(tx-5,plateY+26,tx+5,plateY+26, dead?'#40505e':'#5f7d99', dead?'#2a3843':'#3d566e','#16202a');
    ctx.fill();
    ctx.strokeStyle = 'rgba(6,12,18,.5)'; ctx.lineWidth = 1; ctx.stroke();
  }

  /* ---- 引擎舱与炉镜 ---- */
  if(!dead){
    var pulse = 0.55+Math.sin(tick*0.09)*0.35;
    softGlow(0,-BH*0.50,BW*0.34,'rgba(255,130,60,'+(0.10+pulse*0.06)+')');
    vplate(-26,-BH*0.585,52,36,7, '#5d7994','#3b5268','#1a2833','rgba(150,190,220,.4)');
    rimTop(-26,-BH*0.585,52,36,7,'rgba(230,252,255,.3)');
    ctx.fillStyle = '#16232e'; rrect(-19,-BH*0.555,38,28,5); ctx.fill();
    ctx.fillStyle = lg3(0,-BH*0.555,0,-BH*0.40,'#0d1720','#16232e');
    ctx.fillRect(-19,-BH*0.555,38,10);
    ctx.beginPath(); ctx.arc(0,-BH*0.505,13,0,TAU);
    ctx.fillStyle = rg(-3,-BH*0.52,14,'#ffd9a0','#ff8a3d','#5a1f08'); ctx.fill();
    ctx.strokeStyle = '#7d4b28'; ctx.lineWidth = 1.6; ctx.stroke();
    ctx.beginPath(); ctx.arc(-3,-BH*0.515,4.6,0,TAU);
    ctx.fillStyle = flash?'#fff':'rgba(255,250,235,.95)'; ctx.fill();
    for(var vp=0;vp<2;vp++){
      var vpx = (vp?1:-1)*BW*0.34;
      ctx.beginPath(); ctx.ellipse(vpx,-BH*0.32,12,5.5,0,0,TAU);
      ctx.fillStyle = 'rgba(255,150,70,'+(0.10+pulse*0.10)+')'; ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,190,80,.22)';
    for(var li=0;li<9;li++) ctx.fillRect(-BW*0.42+li*(BW*0.84/9),-52,BW*0.045,2);
  }
  for(var k2=0;k2<3;k2++){
    var on = ((tick+k2*13)%80) < 50;
    var lx2 = -BW*0.30+k2*BW*0.30;
    if(on) softGlow(lx2,-BH*0.97+4,9,'rgba(255,90,100,.35)');
    ctx.beginPath(); ctx.arc(lx2,-BH*0.97+4,3.2,0,TAU);
    ctx.fillStyle = on ? '#ff5964' : '#3a1a20'; ctx.fill();
  }
  if(!dead && Math.random()<0.10){
    particles.push({x:b.x+BW/2-BW*0.44, y:b.y+BH*0.10, vx:rand(-0.5,0.1), vy:rand(-1.3,-0.5),
      life:rand(22,40), max:40, s:rand(3,5), color:'#3d5364', kind:'smoke'});
  }
  ctx.restore();
}
function drawBossCore(b){
  var flash = b.flash>0, dead = b.dead;
  var BW = b.w, BH = b.h;
  var pulse = 0.55+Math.sin(tick*0.08)*0.35;
  ctx.save(); ctx.translate(b.x+BW/2, b.y+BH/2);

  /* 挂链 */
  for(var ch=0;ch<2;ch++){
    var ccx = (ch?1:-1)*BW*0.22;
    ctx.strokeStyle = 'rgba(8,14,20,.6)'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(ccx,-BH*0.50); ctx.lineTo(ccx,-BH*0.40); ctx.stroke();
    for(var lk=0;lk<3;lk++){
      ctx.beginPath(); ctx.ellipse(ccx,-BH*0.50+lk*9,3.6,4.2,0,0,TAU);
      ctx.fillStyle = lg3(ccx-3,0,ccx+3,0, dead?'#4d5a66':'#7791a8', dead?'#33414d':'#455e74','#1b2732');
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,12,18,.5)'; ctx.lineWidth = 1; ctx.stroke();
    }
  }

  if(!dead) softGlow(0,0,BW*0.66,'rgba(255,140,60,'+(0.20+pulse*0.10)+')');

  /* 外环 */
  var rings = [
    {r:0.62, tilt:0.16, w:2.4, c0:'rgba(190,225,245,.30)', c1:'rgba(110,160,195,.18)', spd:7, seg:26},
    {r:0.52, tilt:0.44, w:5.2, c0:'rgba(255,205,140,.75)', c1:'rgba(255,130,50,.45)', spd:13, seg:6},
    {r:0.42, tilt:-0.30, w:2.8, c0:'rgba(160,245,255,.42)', c1:'rgba(60,180,220,.20)', spd:-19, seg:14}
  ];
  for(var r0=0;r0<rings.length;r0++){
    var R = rings[r0];
    ctx.save(); ctx.rotate(tick*0.004*R.spd);
    ctx.scale(1, R.tilt);
    ctx.strokeStyle = dead ? 'rgba(90,105,120,.3)': lg3(-BW*R.r,0,BW*R.r,0,R.c0,R.c1,R.c0);
    ctx.lineWidth = R.w;
    ctx.beginPath(); ctx.arc(0,0,BW*R.r,0,TAU); ctx.stroke();
    if(R.w > 4){
      for(var sg=0;sg<R.seg;sg++){
        var a0 = sg/R.seg*TAU, a1 = a0 + (TAU/R.seg)*0.55;
        ctx.strokeStyle = dead?'rgba(120,135,150,.45)':'rgba(255,235,205,.85)';
        ctx.lineWidth = R.w + 2.6;
        ctx.beginPath(); ctx.arc(0,0,BW*R.r,a0,a1); ctx.stroke();
      }
    } else {
      for(var sg2=0;sg2<R.seg;sg2++){
        var b0 = sg2/R.seg*TAU;
        ctx.strokeStyle = dead?'rgba(80,95,110,.3)':'rgba(200,240,255,.3)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(b0)*BW*R.r, Math.sin(b0)*BW*R.r);
        ctx.lineTo(Math.cos(b0)*BW*R.r*1.06, Math.sin(b0)*BW*R.r*1.06);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /* 六片环甲（带渐变与高光） */
  for(var p=0;p<6;p++){
    var a = tick*0.008 + p*TAU/6;
    ctx.save();
    ctx.translate(Math.cos(a)*BW*0.36, Math.sin(a)*BH*0.30);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(-16,-12); ctx.lineTo(8,-15); ctx.lineTo(20,-5); ctx.lineTo(16,9); ctx.lineTo(-8,12); ctx.lineTo(-19,1);
    ctx.closePath();
    ctx.fillStyle = lg3(0,-15,0,12, flash?'#fff':(dead?'#33414d':'#66849e'), dead?'#26333f':'#3d5670', '#161f28');
    ctx.fill();
    ctx.strokeStyle = 'rgba(7,14,20,.7)'; ctx.lineWidth = 1.3; ctx.stroke();
    ctx.strokeStyle = 'rgba(205,240,255,.30)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-13,-9); ctx.lineTo(7,-12); ctx.lineTo(15,-5); ctx.stroke();
    ctx.strokeStyle = 'rgba(6,12,18,.45)';
    ctx.beginPath(); ctx.moveTo(-10,3); ctx.lineTo(12,2); ctx.stroke();
    for(var rv2=0;rv2<3;rv2++){
      ctx.beginPath(); ctx.arc(-9+rv2*8,7,1.3,0,TAU);
      ctx.fillStyle = 'rgba(190,225,245,.55)'; ctx.fill();
    }
    if(!dead) softGlow(13,-7,7,'rgba(255,170,90,.45)');
    ctx.restore();
  }

  /* 核心外壳 */
  ctx.beginPath(); ctx.arc(0,0,BW*0.30,0,TAU);
  ctx.fillStyle = rg(-BW*0.10,-BW*0.12,BW*0.42, flash?'#fff':(dead?'#3c4c5a':'#7995ad'), dead?'#26333f':'#3b5268','#0e161e');
  ctx.fill();
  ctx.strokeStyle = 'rgba(7,14,20,.75)'; ctx.lineWidth = 2; ctx.stroke();
  for(var t2=0;t2<20;t2++){
    var ta = t2/20*TAU;
    ctx.strokeStyle = dead?'rgba(70,85,100,.35)':'rgba(20,32,42,.45)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ta)*BW*0.245, Math.sin(ta)*BW*0.245);
    ctx.lineTo(Math.cos(ta)*BW*0.285, Math.sin(ta)*BW*0.285);
    ctx.stroke();
  }
  if(!dead){
    var cg = ctx.createRadialGradient(0,0,BW*0.02,0,0,BW*0.24);
    cg.addColorStop(0,'rgba(255,255,242,1)');
    cg.addColorStop(0.30,'rgba(255,220,150,.98)');
    cg.addColorStop(0.64,'rgba(255,140,60,.92)');
    cg.addColorStop(1,'rgba(150,52,14,.34)');
    ctx.fillStyle = cg;
    ctx.beginPath(); ctx.arc(0,0,BW*0.24,0,TAU); ctx.fill();
    ctx.save(); ctx.rotate(tick*0.010);
    ctx.strokeStyle = 'rgba(255,250,228,.4)'; ctx.lineWidth = 3;
    for(var fl=0;fl<3;fl++){
      var fa = fl*TAU/3;
      ctx.beginPath(); ctx.arc(0,0,BW*0.16, fa, fa+0.7); ctx.stroke();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(-BW*0.04,-BW*0.05,BW*0.045,0,TAU);
    ctx.fillStyle = flash?'#fff':'rgba(255,255,248,.95)'; ctx.fill();
    ctx.save(); ctx.rotate(-tick*0.012);
    ctx.strokeStyle = 'rgba(255,205,160,.14)'; ctx.lineWidth = 1.2;
    for(var ei=0;ei<12;ei++){
      var ea = ei*TAU/12;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ea)*BW*0.32, Math.sin(ea)*BW*0.32);
      ctx.lineTo(Math.cos(ea)*BW*0.56, Math.sin(ea)*BW*0.42);
      ctx.stroke();
    }
    ctx.restore();
    for(var db=0;db<4;db++){
      var da = -tick*0.02 + db*TAU/4;
      ctx.save();
      ctx.translate(Math.cos(da)*BW*0.70, Math.sin(da)*BH*0.44);
      ctx.rotate(da*1.6);
      ctx.beginPath(); ctx.rect(-3,-3,6,6);
      ctx.fillStyle = lg3(0,-3,0,3,'#8aa6bd','#546d82','#263440'); ctx.fill();
      ctx.restore();
    }
    var hz2 = 0.5+Math.sin(tick*0.06)*0.3;
    ctx.fillStyle = 'rgba(255,140,60,'+(0.08+hz2*0.08)+')';
    ctx.beginPath(); ctx.ellipse(0,BH*0.44,BW*0.30,9,0,0,TAU); ctx.fill();
  }

  if(!dead && Math.random() < 0.08){
    particles.push({x:b.x+rand(6,b.w-6), y:b.y+rand(0,b.h*0.6), vx:rand(-0.7,0.7), vy:rand(-1.4,-0.4),
      life:rand(20,44), max:44, s:rand(3,6), color:'#54687c', kind:'smoke'});
  }
  ctx.restore();
}
function drawBossHive(b){
  var flash = b.flash>0, dead = b.dead;
  var BW = b.w, BH = b.h;
  ctx.save(); ctx.translate(b.x+BW/2, b.y+BH*0.46 + Math.sin(tick*0.04)*4);

  if(!dead) softGlow(0,4,BW*0.60,'rgba(110,240,150,.18)');

  /* 三对节肢（上亮下暗形成圆柱感） */
  for(var L=0;L<3;L++){
    for(var side=-1; side<=1; side+=2){
      var ay = -34 + L*30, ax = side*BW*0.14;
      var kx = ax + side*(24+L*4), ky = ay + 22;
      var fx = kx + side*(16+L*2), fy = ky + 26-L*4;
      ctx.lineCap = 'round';
      ctx.strokeStyle = dead?'#1d2a1d':'#25402c'; ctx.lineWidth = 8.4;
      ctx.beginPath(); ctx.moveTo(ax,ay); ctx.lineTo(kx,ky); ctx.stroke();
      ctx.strokeStyle = dead?'#4a5a42':'#6fa87b'; ctx.lineWidth = 6.2;
      ctx.beginPath(); ctx.moveTo(ax,ay-1.2); ctx.lineTo(kx,ky-1.2); ctx.stroke();
      ctx.strokeStyle = 'rgba(215,255,220,.18)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(ax,ay-2.6); ctx.lineTo(kx,ky-2.6); ctx.stroke();

      ctx.strokeStyle = dead?'#1d2a1d':'#25402c'; ctx.lineWidth = 5.6;
      ctx.beginPath(); ctx.moveTo(kx,ky); ctx.lineTo(fx,fy); ctx.stroke();
      ctx.strokeStyle = dead?'#4a5a42':'#6fa87b'; ctx.lineWidth = 3.6;
      ctx.beginPath(); ctx.moveTo(kx,ky-0.8); ctx.lineTo(fx,fy-0.8); ctx.stroke();

      ctx.beginPath(); ctx.arc(kx,ky,5.6,0,TAU);
      ctx.fillStyle = rg(kx-1.6,ky-1.6,6.4, dead?'#5b6a52':'#8cc294', dead?'#2c3a2c':'#3d6146','#16201600');
      ctx.fill();
      ctx.strokeStyle = 'rgba(6,14,8,.45)'; ctx.lineWidth = 1; ctx.stroke();

      ctx.strokeStyle = dead?'#33452f':'#8fd39d'; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.moveTo(fx,fy); ctx.lineTo(fx+side*6,fy+7); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(fx,fy); ctx.lineTo(fx-side*2,fy+8); ctx.stroke();
    }
  }

  /* 腹部 */
  ctx.beginPath(); ctx.ellipse(0,14,BW*0.34,BH*0.34,0,0,TAU);
  ctx.fillStyle = rg(-BW*0.12,-BH*0.06,BW*0.60, flash?'#fff':(dead?'#3d4a3a':'#5f8666'), dead?'#1d2a1d':'#2c4733','#0e1710');
  ctx.fill();
  ctx.strokeStyle = 'rgba(5,12,7,.65)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(190,255,205,.18)'; ctx.lineWidth = 1.4;
  for(var ar=0;ar<3;ar++){
    ctx.beginPath();
    ctx.ellipse(0, 6+ar*11, BW*0.30*(1-ar*0.13), BH*0.10, 0, 0, Math.PI);
    ctx.stroke();
  }
  for(var rvp=0;rvp<7;rvp++){
    var ang2 = -0.9 + rvp*0.3;
    ctx.beginPath();
    ctx.arc(Math.cos(ang2)*BW*0.31, 10+Math.sin(ang2)*BH*0.20, 1.5, 0, TAU);
    ctx.fillStyle = 'rgba(200,255,215,.35)'; ctx.fill();
  }

  /* 胸节 */
  ctx.beginPath();
  for(var k=0;k<6;k++){
    var ang = k/6*TAU + Math.PI/6;
    var px = Math.cos(ang)*BW*0.22, py = -40 + Math.sin(ang)*BH*0.16;
    if(k===0) ctx.moveTo(px,py); else ctx.lineTo(px,py);
  }
  ctx.closePath();
  ctx.fillStyle = lg3(0,-56,0,-24, flash?'#fff':(dead?'#42503e':'#6f9877'), dead?'#243020':'#365840','#101a12');
  ctx.fill();
  ctx.strokeStyle = 'rgba(5,12,7,.6)'; ctx.lineWidth = 2; ctx.stroke();
  for(var hx=-1;hx<=1;hx++){
    ctx.strokeStyle = 'rgba(190,255,205,.14)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(hx*9, -40, 4.6, 0, TAU); ctx.stroke();
  }

  /* 头部装甲 */
  ctx.beginPath(); ctx.ellipse(0,-64,BW*0.20,BH*0.14,0,0,TAU);
  ctx.fillStyle = rg(-BW*0.06,-BH*0.19,BW*0.30, dead?'#4e5c45':'#7ba887', dead?'#2a3a28':'#3f6647','#111c13');
  ctx.fill();
  ctx.strokeStyle = 'rgba(5,12,7,.6)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(0,-64,BW*0.13,BH*0.085,0,0,TAU);
  ctx.fillStyle = 'rgba(6,14,8,.72)'; ctx.fill();
  if(!dead){
    var blink = (tick%180) < 12 ? 0.35 : 1;
    for(var e2=0;e2<5;e2++){
      var ex = (-2+e2)*8, ey = -66 + Math.abs(e2-2)*2.4;
      softGlow(ex,ey,11,'rgba(255,140,80,.22)');
      ctx.beginPath(); ctx.ellipse(ex,ey,3.2,2.4*blink,0,0,TAU);
      ctx.fillStyle = e2===2?'#fff6c0':'#ff8a5c'; ctx.fill();
    }
    ctx.fillStyle = '#456b4d';
    ctx.beginPath(); ctx.moveTo(-7,-52); ctx.lineTo(7,-52); ctx.lineTo(3,-42); ctx.lineTo(-3,-42); ctx.closePath(); ctx.fill();
    glowCircle(0,-47,3,'rgba(150,255,180,.5)',0.75);
  }

  /* 背棘 */
  for(var sp=0;sp<3;sp++){
    var sy = -18-sp*7, sx2 = Math.sin(sp*1.7)*4;
    ctx.beginPath();
    ctx.moveTo(-4+sx2,sy+6); ctx.lineTo(4+sx2,sy+6); ctx.lineTo(sx2-4,sy-16-sp*3);
    ctx.closePath();
    ctx.fillStyle = lg3(sx2-4,sy-16,sx2+4,sy+6, '#6f9877','#3d6146','#18240f');
    ctx.fill();
    if(!dead) glowCircle(sx2-1,sy-8-sp*2,2.2,'rgba(140,255,170,.45)',0.55);
  }

  /* 卵囊 */
  var pods = [[-19,50,7],[0,56,9],[19,52,7],[-9,66,5],[10,64,5]];
  for(var pd=0;pd<pods.length;pd++){
    var pxx = pods[pd][0], pyy = pods[pd][1], prr = pods[pd][2];
    ctx.beginPath(); ctx.ellipse(pxx,pyy,prr*1.12,prr*1.35,0,0,TAU);
    ctx.fillStyle = rg(pxx-prr*0.35,pyy-prr*0.4,prr*1.8, dead?'#4b5a47':'#6e9877', dead?'#2a3a2c':'#3a5c42','#101a12');
    ctx.fill();
    ctx.strokeStyle = 'rgba(5,12,7,.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    if(!dead){
      var pp = 0.5+Math.sin(tick*0.09+pd)*0.35;
      softGlow(pxx,pyy,prr*1.7,'rgba(130,255,160,'+(0.20+pp*0.16)+')');
      ctx.beginPath(); ctx.ellipse(pxx-prr*0.3,pyy-prr*0.34,prr*0.26,prr*0.34,0,0,TAU);
      ctx.fillStyle = 'rgba(232,255,235,.6)'; ctx.fill();
    }
  }
  if(!dead){
    var dp = (tick*0.05)%1;
    ctx.fillStyle = 'rgba(150,255,180,'+(0.55-dp*0.4)+')';
    ctx.beginPath(); ctx.ellipse(0, BH*0.42 + dp*14, 1.8, 3.4, 0, 0, TAU); ctx.fill();
  }
  ctx.lineCap = 'butt';
  ctx.restore();
}
function drawBossWarden(b){
  var flash = b.flash>0, dead = b.dead;
  var BW = b.w, BH = b.h;
  ctx.save(); ctx.translate(b.x+BW/2, b.y+BH);

  ctx.fillStyle = rg(0,0,BW*0.46,'rgba(0,0,0,.55)','rgba(0,0,0,.26)','rgba(0,0,0,0)');
  ctx.beginPath(); ctx.ellipse(0,1,BW*0.46,15,0,0,TAU); ctx.fill();

  /* 双腿 */
  for(var L=0;L<2;L++){
    var lx = L ? 26 : -30;
    var sw = Math.sin((b.anim||0)+L*Math.PI)*2.2;
    vplate(lx-16,-84,32,22,6, dead?'#3a4a58':'#5a7793', dead?'#26333f':'#3a5068','#121b24','rgba(130,170,200,.35)');
    vplate(lx-14+sw*0.3,-66,28,34,6, dead?'#41505e':'#627f9a', dead?'#2a3a47':'#3d5470','#141d26','rgba(130,170,200,.35)');
    rimTop(lx-14+sw*0.3,-66,28,34,6);
    ctx.fillStyle = lg3(lx-11,-62,lx+11,-62,'rgba(215,248,255,.35)','rgba(215,248,255,.06)','rgba(0,0,0,0)');
    rrect(lx-11+sw*0.3,-62,22,12,3); ctx.fill();
    vplate(lx-16+sw,-36,32,16,5, dead?'#4a5a68':'#6d8ba6', dead?'#2b3b48':'#40586f','#141d26','rgba(130,170,200,.4)');
    rimTop(lx-16+sw,-36,32,16,5);
    if(!dead) softGlow(lx+sw,-28,8,'rgba(120,235,255,.35)');
    vplate(lx-11+sw,-22,22,18,4, dead?'#3d4c5a':'#5b7893', dead?'#26333f':'#39506a','#111a23','rgba(120,160,190,.35)');
    vplate(lx-18+sw,-7,36,7,2, dead?'#3a4a58':'#5a7691', dead?'#24313d':'#33495d','#0f171f');
    ctx.fillStyle = 'rgba(225,250,255,.3)'; ctx.fillRect(lx-18+sw,-7,36,1.6);
    ctx.strokeStyle = 'rgba(6,12,18,.5)'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(lx-19,-58); ctx.lineTo(lx-19+sw*0.6,-38); ctx.stroke();
    ctx.strokeStyle = 'rgba(190,235,255,.22)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(lx-19.6,-58); ctx.lineTo(lx-19.6+sw*0.6,-38); ctx.stroke();
  }

  /* 躯干 */
  ctx.beginPath();
  ctx.moveTo(-40,-84); ctx.lineTo(38,-88); ctx.lineTo(46,-140);
  ctx.lineTo(40,-176); ctx.lineTo(-42,-172); ctx.lineTo(-48,-140);
  ctx.closePath();
  ctx.fillStyle = lg3(-40,-176,30,-84, flash?'#fff':(dead?'#4c5b69':'#6b8aa6'), dead?'#2c3b48':'#3b5268','#111a23');
  ctx.fill();
  ctx.strokeStyle = 'rgba(6,12,18,.6)'; ctx.lineWidth = 2.4; ctx.stroke();
  /* 胸甲 */
  ctx.beginPath();
  ctx.moveTo(-38,-170); ctx.lineTo(36,-174); ctx.lineTo(42,-146); ctx.lineTo(-44,-142);
  ctx.closePath();
  ctx.fillStyle = lg3(-38,-174,30,-142, dead?'#5d6c7a':'#82a2bd', dead?'#36485a':'#4a6785','#1b2632'); ctx.fill();
  ctx.strokeStyle = 'rgba(6,12,18,.5)'; ctx.lineWidth = 1.4; ctx.stroke();
  ctx.strokeStyle = 'rgba(6,12,18,.45)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(-30,-158); ctx.lineTo(-6,-152); ctx.lineTo(-6,-104); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(28,-160); ctx.lineTo(8,-154); ctx.lineTo(8,-106); ctx.stroke();
  vplate(-40,-108,80,14,4, dead?'#3b4a58':'#5b7893', dead?'#26333f':'#39506a','#111a23','rgba(130,170,200,.35)');
  rimTop(-40,-108,80,14,4);
  for(var sk=0;sk<2;sk++){
    ctx.beginPath();
    if(sk===0){ ctx.moveTo(-38,-96); ctx.lineTo(-22,-92); ctx.lineTo(-24,-72); ctx.lineTo(-40,-74); }
    else { ctx.moveTo(38,-96); ctx.lineTo(22,-92); ctx.lineTo(24,-72); ctx.lineTo(40,-74); }
    ctx.closePath();
    ctx.fillStyle = lg3(0,-96,0,-72, dead?'#4a5a68':'#6b89a4', dead?'#2c3b48':'#3d5570','#141d26'); ctx.fill();
    ctx.strokeStyle = 'rgba(6,12,18,.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  }

  /* 肩甲与导弹舱 */
  for(var sh=0;sh<2;sh++){
    var sxs = sh ? BW*0.30 : -BW*0.30;
    vplate(sxs-20,-178,40,40,10, dead?'#4d5c6a':'#6f8ea9', dead?'#2b3a47':'#3d5570','#121b24','rgba(140,180,210,.4)');
    rimTop(sxs-20,-178,40,40,10,'rgba(225,250,255,.32)');
    ctx.fillStyle = lg3(sxs-15,-174,sxs+15,-174,'rgba(215,248,255,.28)','rgba(215,248,255,.04)','rgba(0,0,0,0)');
    rrect(sxs-15,-174,30,11,4); ctx.fill();
    for(var mp=0;mp<3;mp++){
      var mx = sxs-12 + mp*11;
      ctx.fillStyle = '#0d1720'; rrect(mx,-160,9,13,2); ctx.fill();
      if(!dead) softGlow(mx+4.5,-154,6,'rgba(255,190,90,.35)');
    }
    ctx.beginPath();
    ctx.moveTo(sxs-7,-178); ctx.lineTo(sxs+7,-178); ctx.lineTo(sxs,-190);
    ctx.closePath();
    ctx.fillStyle = lg3(sxs-7,-190,sxs+7,-178, '#a9c6de','#5c7a95','#1b2632'); ctx.fill();
  }

  /* 头 */
  ctx.beginPath(); ctx.arc(0,-188,18,0,TAU);
  ctx.fillStyle = rg(-5,-194,26, dead?'#6b7a88':'#8dabc4', dead?'#33434f':'#46617b','#101922');
  ctx.fill();
  ctx.strokeStyle = 'rgba(6,12,18,.55)'; ctx.lineWidth = 1.8; ctx.stroke();
  ctx.fillStyle = lg3(-15,-196,15,-196, dead?'#5b6a78':'#7e9db8', dead?'#36465a':'#4a6785','#22313e');
  rrect(-15,-196,30,11,4); ctx.fill();
  ctx.fillStyle = 'rgba(4,10,16,.8)'; rrect(-13,-192,26,10,3); ctx.fill();
  if(!dead) softGlow(5,-187,8,'rgba(255,90,100,.4)');
  ctx.beginPath(); ctx.arc(5,-187,3.4,0,TAU);
  ctx.fillStyle = dead?'#5a3038':'#ff5964'; ctx.fill();
  ctx.fillStyle = lg3(0,-179,0,-174,'#5f7c96','#31455a');
  rrect(-16,-179,11,5,2); ctx.fill(); rrect(5,-179,11,5,2); ctx.fill();
  ctx.fillStyle = lg3(0,-192,0,-178,'#6d8ca6','#35485c');
  rrect(-21,-192,6,14,2); ctx.fill(); rrect(15,-192,6,14,2); ctx.fill();
  ctx.strokeStyle = 'rgba(6,12,18,.5)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-4,-205); ctx.lineTo(-11,-221); ctx.stroke();
  ctx.strokeStyle = 'rgba(200,235,255,.25)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(-4.6,-205); ctx.lineTo(-11.6,-221); ctx.stroke();

  /* 胸口核心 */
  if(!dead){
    var pulse2 = 0.55+Math.sin(tick*0.07)*0.35;
    softGlow(0,-150,BW*0.30,'rgba(255,70,80,'+(0.16+pulse2*0.07)+')');
    ctx.beginPath(); ctx.arc(0,-150,15,0,TAU);
    ctx.fillStyle = rg(-4,-154,16,'#8ea9c0','#3a4f64','#131c24'); ctx.fill();
    ctx.strokeStyle = 'rgba(5,11,17,.65)'; ctx.lineWidth = 1.6; ctx.stroke();
    var cg2 = ctx.createRadialGradient(0,-150,1,0,-150,13);
    cg2.addColorStop(0,'rgba(255,245,245,1)');
    cg2.addColorStop(0.5,'rgba(255,88,100,.96)');
    cg2.addColorStop(1,'rgba(110,18,24,.4)');
    ctx.fillStyle = cg2; ctx.beginPath(); ctx.arc(0,-150,13,0,TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(-3,-154,4,0,TAU);
    ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.fill();
    for(var vg=0;vg<3;vg++){
      ctx.fillStyle = 'rgba(255,150,80,'+(0.6-vg*0.14)+')';
      ctx.fillRect(-18,-136+vg*6,36,2.4);
    }
  }

  /* 左臂与护盾 */
  vplate(-BW*0.40,-160,24,30,6, dead?'#44535f':'#62809b', dead?'#27343f':'#3a5268','#121b24','rgba(130,170,200,.35)');
  ctx.beginPath(); ctx.arc(-BW*0.40+10,-128,9,0,TAU);
  ctx.fillStyle = rg(-BW*0.40+7,-131,10,'#7c99b4','#3a4f64','#131c24'); ctx.fill();
  ctx.strokeStyle = 'rgba(6,12,18,.5)'; ctx.lineWidth = 1.2; ctx.stroke();
  vplate(-BW*0.42,-132,20,30,5, dead?'#4a5a68':'#68869f', dead?'#2a3945':'#3c5369','#121b24','rgba(130,170,200,.35)');
  ctx.beginPath();
  ctx.moveTo(-BW*0.44,-138); ctx.lineTo(-BW*0.44+34,-134); ctx.lineTo(-BW*0.44+30,-92);
  ctx.lineTo(-BW*0.44+6,-86); ctx.lineTo(-BW*0.44,-92); ctx.closePath();
  ctx.fillStyle = lg3(-BW*0.44,-138,-BW*0.44+34,-86, dead?'#5b6a78':'#7d9cb8', dead?'#34434f':'#48627c','#171f28');
  ctx.fill();
  ctx.strokeStyle = 'rgba(6,12,18,.6)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-BW*0.44+6,-132); ctx.lineTo(-BW*0.44+28,-129); ctx.lineTo(-BW*0.44+24,-96);
  ctx.lineTo(-BW*0.44+8,-92); ctx.closePath();
  ctx.fillStyle = 'rgba(125,235,255,.10)'; ctx.fill();
  ctx.strokeStyle = 'rgba(140,235,255,.28)'; ctx.lineWidth = 1.2; ctx.stroke();

  /* 右臂臂炮 */
  vplate(30,-172,28,34,7, dead?'#4a5a68':'#6a88a3', dead?'#2a3945':'#3c5369','#121b24','rgba(130,170,200,.35)');
  ctx.fillStyle = lg3(34,-168,54,-156,'rgba(215,248,255,.30)','rgba(215,248,255,.05)','rgba(0,0,0,0)');
  rrect(34,-168,20,12,4); ctx.fill();
  var ang = 0;
  if(player){
    ang = Math.atan2((player.y+player.h/2)-(b.y+b.h-150), (player.x+player.w/2)-(b.x+b.w/2));
    ang = clamp(ang, -1.15, 1.15);
  }
  ctx.save(); ctx.translate(46,-140); ctx.rotate(ang);
  ctx.beginPath(); ctx.arc(0,0,12,0,TAU);
  ctx.fillStyle = rg(-3,-3,13,'#7f9cb7','#3f546a','#141d26'); ctx.fill();
  ctx.strokeStyle = 'rgba(6,12,18,.55)'; ctx.lineWidth = 1.4; ctx.stroke();
  vplate(8,-12,40,24,6, dead?'#4c5b69':'#6d8ba6', dead?'#2c3b48':'#3d5570','#131c24','rgba(130,170,200,.4)');
  rimTop(8,-12,40,24,6,'rgba(225,250,255,.3)');
  ctx.beginPath(); ctx.arc(24,0,9,0,TAU);
  ctx.fillStyle = rg(22,-3,10,'#8fa9bf','#425569','#131c24'); ctx.fill();
  ctx.strokeStyle = 'rgba(255,190,90,.35)'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#0c1720'; rrect(46,-7,22,14,3); ctx.fill();
  ctx.fillStyle = lg3(0,-7,0,7,'#3a5064','#1d2b36'); rrect(52,-9,6,18,2); ctx.fill();
  rrect(61,-9,6,18,2); ctx.fill();
  ctx.fillStyle = 'rgba(220,250,255,.16)'; ctx.fillRect(46,-6.4,22,1.6);
  if(!dead) softGlow(70,0,14,'rgba(255,90,100,.35)');
  ctx.restore();

  if(!dead){
    for(var ex=0;ex<2;ex++){
      var exx = -BW*0.16+ex*BW*0.12;
      vplate(exx-6,-186,12,18,3, dead?'#2f3d49':'#4a6076', dead?'#22303b':'#2f4457','#0f171f');
      softGlow(exx,-186,13,'rgba(255,120,60,.30)');
    }
    if(Math.random()<0.06){
      particles.push({x:b.x+b.w/2-14, y:b.y+b.h*0.55, vx:rand(-0.5,0.2), vy:rand(-1.7,-0.7),
        life:rand(14,30), max:30, s:rand(3,6), color:'#54687c', kind:'smoke'});
    }
    for(var mi=0;mi<3;mi++){
      softGlow(-BW*0.36+mi*9,-176,6,'rgba(255,90,100,.30)');
    }
  }
  ctx.restore();
}
function drawBoss(){
  if(!boss) return;
  if(boss.type === 'press') drawBossPress(boss);
  else if(boss.type === 'core') drawBossCore(boss);
  else if(boss.type === 'hive') drawBossHive(boss);
  else drawBossWarden(boss);
}

var RAR_GEAR_COL = ['#eaf4ff','#6fb7ff','#c58bff','#ffd166','#ff6b6b'];
function gearTint(key, fallback){
  var g = run.gear[key];
  if(!g) return fallback || '#3f5a6d';
  return RAR_GEAR_COL[g.rarity] || '#8a9cad';
}
function drawWeaponShape(w, P){
  var base = w ? w.base : 'bolt';
  var shape = w && w.shape ? w.shape : base;
  var col = w ? w.color : '#6ff4ff';
  var flash = P && P.muzzle > 0;
  if(w && w.evolved){
    ctx.globalAlpha = 0.28 + Math.sin(tick*0.08)*0.12 + (w.perfect ? 0.12 : 0);
    glowCircle(22,0,w.perfect ? 20 : 16, w.perfect ? 'rgba(255,225,140,0.55)' : 'rgba(255,214,120,0.4)');
    ctx.globalAlpha = 1;
  }
  if(shape === 'nail'){
    ctx.fillStyle = '#2f4658'; rrect(-2,-6,12,11,3); ctx.fill();
    ctx.fillStyle = '#243642'; rrect(6,-4.5,26,4,2); ctx.fill();
    ctx.fillStyle = col;
    for(var n2=0;n2<4;n2++){
      ctx.beginPath(); ctx.moveTo(32+n2*3,-2.5); ctx.lineTo(38+n2*3,0); ctx.lineTo(32+n2*3,2.5);
      ctx.closePath(); ctx.fill();
    }
    if(flash) glowCircle(44,0,8,'rgba(168,255,111,0.5)');
  } else if(shape === 'slag'){
    ctx.fillStyle = '#2a3d4c'; rrect(-3,-8,13,16,4); ctx.fill();
    ctx.fillStyle = '#3d586d'; rrect(8,-6,18,12,4); ctx.fill();
    ctx.fillStyle = col; rrect(24,-8,9,16,4); ctx.fill();
    ctx.fillStyle = '#1a2a36'; rrect(4,6,10,8,3); ctx.fill();
    if(flash){ ctx.globalAlpha = 0.7; glowCircle(38,0,14,'rgba(255,176,102,0.55)'); ctx.globalAlpha = 1; }
  } else if(shape === 'swarm'){
    ctx.fillStyle = '#33475a'; rrect(-2,-10,16,20,4); ctx.fill();
    for(var s3=0;s3<3;s3++){
      ctx.fillStyle = '#22333f'; rrect(12,-8+s3*6,22,4,2); ctx.fill();
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(35,-6+s3*6,2.4,0,TAU); ctx.fill();
    }
    if(flash) glowCircle(40,0,10,'rgba(255,143,184,0.45)');
  } else if(shape === 'gravity'){
    ctx.fillStyle = '#2d4152'; rrect(-2,-7,12,14,4); ctx.fill();
    ctx.fillStyle = '#1b2a34'; ctx.beginPath(); ctx.arc(6,0,10,0,TAU); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(6,0,6.5,0,TAU); ctx.stroke();
    ctx.fillStyle = '#3b5568'; rrect(14,-4,18,8,3); ctx.fill();
    glowCircle(6,0,4,col,0.9);
  } else if(shape === 'rail'){
    ctx.fillStyle = '#33475a'; rrect(-2,-7,12,14,3); ctx.fill();
    ctx.fillStyle = '#243642'; rrect(8,-4,34,3.2,1.5); ctx.fill();
    ctx.fillStyle = '#243642'; rrect(8,1,34,3.2,1.5); ctx.fill();
    for(var r2=0;r2<4;r2++){ ctx.fillStyle = col; ctx.fillRect(14+r2*7,-1.6,3,3.2); }
    if(flash) glowCircle(44,0,10,'rgba(255,214,255,0.5)');
  } else if(base === 'flame'){
    ctx.fillStyle = '#2a3d4c'; rrect(-3,-7,11,14,4); ctx.fill();
    ctx.fillStyle = '#37556b'; rrect(7,-6,24,12,4); ctx.fill();
    ctx.fillStyle = '#1a2a36'; rrect(2,6,8,9,3); ctx.fill();
    ctx.fillStyle = '#ff8a3d'; rrect(31,-3.5,7,7,2); ctx.fill();
    if(flash){ ctx.globalAlpha = 0.8; glowCircle(44,0,13,'rgba(255,150,60,0.5)'); ctx.globalAlpha = 1; }
  } else if(base === 'missile'){
    ctx.fillStyle = '#33475a'; rrect(-2,-9,10,18,4); ctx.fill();
    for(var i2=0;i2<3;i2++){
      ctx.fillStyle = '#22333f'; rrect(8,-7+i2*5,24,4,2); ctx.fill();
      ctx.fillStyle = col; ctx.fillRect(30,-6.5+i2*5,3,3);
    }
  } else if(base === 'grenade'){
    ctx.fillStyle = '#2d4152'; rrect(-2,-6,12,12,5); ctx.fill();
    ctx.fillStyle = '#1b2a34'; ctx.beginPath(); ctx.arc(4,0,9,0,TAU); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(4,0,4,0,TAU); ctx.fill();
    ctx.fillStyle = '#3b5568'; rrect(12,-5,20,10,4); ctx.fill();
    ctx.fillStyle = '#12202a'; rrect(28,-6,7,12,3); ctx.fill();
  } else if(base === 'beam'){
    ctx.fillStyle = '#2b4152'; rrect(-2,-5,10,10,4); ctx.fill();
    ctx.fillStyle = '#35506a'; rrect(8,-3.5,30,7,3); ctx.fill();
    for(var j=0;j<3;j++){
      ctx.strokeStyle = 'rgba(139,233,255,0.65)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(14+j*7,0,4.5,0,TAU); ctx.stroke();
    }
    glowCircle(40,0,5,col,0.9);
  } else if(base === 'saw'){
    ctx.fillStyle = '#2d4152'; rrect(-2,-6,16,12,4); ctx.fill();
    ctx.save(); ctx.translate(28,0); ctx.rotate(tick*0.7);
    for(var s2=0;s2<7;s2++){
      ctx.save(); ctx.rotate(s2*TAU/7);
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(9,-2.4); ctx.lineTo(17,0); ctx.lineTo(9,2.4); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0,0,10,0,TAU); ctx.fill();
    ctx.fillStyle = '#101c26'; ctx.beginPath(); ctx.arc(0,0,4,0,TAU); ctx.fill();
    ctx.restore();
  } else if(base === 'chain'){
    ctx.fillStyle = '#2d4152'; rrect(-2,-6,12,12,4); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = 2;
    for(var c2=0;c2<3;c2++){ ctx.beginPath(); ctx.arc(13+c2*6,0,4,0,TAU); ctx.stroke(); }
    ctx.fillStyle = '#3b5568'; rrect(31,-4,10,8,3); ctx.fill();
    if(flash) glowCircle(43,0,9,'rgba(179,139,255,0.5)');
  } else if(base === 'mine'){
    ctx.fillStyle = '#2d4152'; rrect(-2,-8,16,16,4); ctx.fill();
    ctx.fillStyle = '#1b2a34'; rrect(2,-5,10,10,2); ctx.fill();
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(7,0,3,0,TAU); ctx.fill();
    ctx.fillStyle = '#3b5568'; rrect(14,-3,14,6,3); ctx.fill();
  } else {
    ctx.fillStyle = '#3d5b76'; rrect(-2,-5,12,9,3); ctx.fill();
    ctx.fillStyle = '#23343f'; rrect(6,-5.5,24,11,3); ctx.fill();
    ctx.fillStyle = '#3f5f78'; ctx.fillRect(12,-2.5,13,3);
    ctx.fillStyle = '#101c26'; ctx.fillRect(9,4.5,7,6);
    ctx.fillStyle = col; ctx.fillRect(28,-4,6,8);
    if(flash){
      ctx.globalAlpha = P.muzzle/5;
      glowCircle(37,0,11,'rgba(255,240,170,0.45)');
      ctx.fillStyle = '#fff6c0';
      ctx.beginPath(); ctx.moveTo(34,-5); ctx.lineTo(46,0); ctx.lineTo(34,5); ctx.closePath(); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  if(w && w.mods && w.mods.length >= 3) glowCircle(6,0,9,'rgba(255,209,102,0.3)');
}

function drawShieldFx(){
  if(!player || !player.shieldOn) return;
  var P = player, cx = P.x+P.w/2, cy = P.y+P.h/2;
  var pulse = 0.5 + Math.sin(tick*0.18)*0.16 + (P.shieldFlash > 0 ? 0.18 : 0);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = 'rgba(140,190,255,' + pulse.toFixed(3) + ')';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(cx, cy, 26 + Math.sin(tick*0.12)*1.5, 0, TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(90,140,255,' + (pulse*0.55).toFixed(3) + ')';
  ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(cx, cy, 21, 0, TAU); ctx.stroke();
  for(var i=0;i<6;i++){
    var a = tick*0.03 + i*TAU/6;
    ctx.fillStyle = 'rgba(190,220,255,' + (0.25 + pulse*0.25).toFixed(3) + ')';
    ctx.beginPath(); ctx.arc(cx + Math.cos(a)*26, cy + Math.sin(a)*26, 1.6, 0, TAU); ctx.fill();
  }
  ctx.restore();
}
function drawPlayer(){
  if(!player || state === 'dying') return;
  var P = player;
  if(P.inv > 0 && state === 'playing' && P.inv < 9000 && Math.floor(tick/4)%2 === 0) return;
  var cx = P.x+P.w/2, cy = P.y+P.h/2;
  var moving = Math.abs(P.vx) > 0.5 && P.onGround;
  var sw = moving ? Math.sin(P.anim*0.35)*4 : 0;
  var bob = moving ? Math.abs(Math.sin(P.anim*0.35))*1.4 : Math.sin(tick*0.06)*0.8;

  var shG = ctx.createRadialGradient(cx, P.y+P.h+2, 1, cx, P.y+P.h+2, 22);
  shG.addColorStop(0,'rgba(0,0,0,0.45)'); shG.addColorStop(1,'rgba(0,0,0,0)');
  ctx.save(); ctx.translate(cx, P.y+P.h+2); ctx.scale(1,0.28);
  ctx.fillStyle = shG; ctx.beginPath(); ctx.arc(0,0,22,0,TAU); ctx.fill(); ctx.restore();

  var bootsC = gearTint('boots','#1d2c3a');
  var pantsC = gearTint('pants','#2c4152');
  var topC = gearTint('top','#33506a');
  var gloveC = gearTint('gloves','#3b5871');
  var hatC = gearTint('hat','#3b5871');
  if(run.gear.hat && run.gear.gloves && run.gear.top && run.gear.pants && run.gear.boots){
    glowCircle(cx, cy, 27, 'rgba(120,240,255,0.13)');
  }

  ctx.save(); ctx.translate(cx,cy+bob); ctx.scale(P.face,1);

  // 环境背光
  var haloG = ctx.createRadialGradient(0,-6,2,0,-6,26);
  haloG.addColorStop(0,'rgba(70,220,255,0.20)');
  haloG.addColorStop(1,'rgba(70,220,255,0)');
  ctx.fillStyle = haloG; ctx.beginPath(); ctx.arc(0,-6,26,0,TAU); ctx.fill();

  // 后侧手臂
  ctx.fillStyle = '#162838'; rrect(9.2,-2.4,4.8,7.2,2); ctx.fill();

  // 背包与推进口
  var packG = ctx.createLinearGradient(-17.4,-9,-10,7);
  packG.addColorStop(0,'#3b5f7a'); packG.addColorStop(0.5,'#233d51'); packG.addColorStop(1,'#0f1d28');
  ctx.fillStyle = packG; rrect(-17.4,-9,6.8,16,3.2); ctx.fill();
  ctx.fillStyle = 'rgba(120,235,255,0.5)'; ctx.fillRect(-16.4,-7,1.3,10.5);
  ctx.fillStyle = '#0a141d'; rrect(-17,3.6,6,3.2,1.4); ctx.fill();
  glowCircle(-15.2,8.4,2.2,'rgba(90,220,255,0.45)',0.8);
  glowCircle(-12.6,8.4,1.8,'rgba(90,220,255,0.35)',0.8);
  if(P.jetOn){
    var jetFl = 6+Math.sin(tick*0.7)*2;
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(125,250,255,0.72)';
    ctx.beginPath(); ctx.moveTo(-17,9); ctx.lineTo(-12,9); ctx.lineTo(-14.5,9+jetFl); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,90,0.55)';
    ctx.beginPath(); ctx.moveTo(-16,9); ctx.lineTo(-13,9); ctx.lineTo(-14.5,9+jetFl*0.55); ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // 腿部（大腿 + 装甲线）
  var legG = ctx.createLinearGradient(-8,7,6,16);
  legG.addColorStop(0, pantsC); legG.addColorStop(0.45,'#2b4559'); legG.addColorStop(1,'#132330');
  ctx.fillStyle = legG;
  rrect(-7.4,7,6.4,7,2.4); ctx.fill();
  rrect(1,7,6.4,7,2.4); ctx.fill();
  ctx.strokeStyle = 'rgba(10,20,28,0.55)'; ctx.lineWidth = 0.8;
  ctx.beginPath(); ctx.moveTo(-6.6,9.4); ctx.lineTo(-1.4,9.4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1.8,9.4); ctx.lineTo(7,9.4); ctx.stroke();
  // 膝盘
  ctx.fillStyle = '#476b86';
  ctx.beginPath(); ctx.arc(-4.2,13.8,2.5,0,TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(4.2,13.8,2.5,0,TAU); ctx.fill();
  ctx.fillStyle = '#1a2b38';
  ctx.beginPath(); ctx.arc(-4.2,13.8,1.5,0,TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(4.2,13.8,1.5,0,TAU); ctx.fill();
  ctx.fillStyle = 'rgba(150,240,255,0.65)';
  ctx.beginPath(); ctx.arc(-4.2,13.8,0.75,0,TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(4.2,13.8,0.75,0,TAU); ctx.fill();
  // 小腿 + 液压杆
  ctx.fillStyle = '#22394c';
  rrect(-7,14.4,5.6,3.4,1.6); ctx.fill();
  rrect(1.4,14.4,5.6,3.4,1.6); ctx.fill();
  ctx.strokeStyle = 'rgba(150,220,245,0.35)'; ctx.lineWidth = 0.7;
  ctx.beginPath(); ctx.moveTo(-6.2,15); ctx.lineTo(-6.2,17.2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6.2,15); ctx.lineTo(6.2,17.2); ctx.stroke();

  // 靴子（靴筒 + 鞋底 + 鞋头亮边）
  var bootG = ctx.createLinearGradient(0,15,0,21);
  bootG.addColorStop(0, bootsC); bootG.addColorStop(0.6,'#22384b'); bootG.addColorStop(1,'#0b151d');
  ctx.fillStyle = bootG;
  rrect(-9.2+sw,15.8,8.4,4.2,1.8); ctx.fill();
  rrect(1.2-sw,15.8,8.4,4.2,1.8); ctx.fill();
  ctx.fillStyle = 'rgba(180,235,255,0.20)';
  ctx.fillRect(-8.8+sw,16.6,7.4,0.9); ctx.fillRect(1.6-sw,16.6,7.4,0.9);
  ctx.fillStyle = '#0a1219';
  rrect(-9.6+sw,19.4,9,2.2,1); ctx.fill();
  rrect(1.2-sw,19.4,9,2.2,1); ctx.fill();
  ctx.fillStyle = 'rgba(120,200,230,0.25)';
  ctx.fillRect(-9.4+sw,19.6,8.6,0.5); ctx.fillRect(1.4-sw,19.6,8.6,0.5);

  // 腰带
  ctx.fillStyle = '#24394b'; rrect(-10,6.4,20,3.6,1.6); ctx.fill();
  var beltG = ctx.createLinearGradient(-10,7,-10,9.6);
  beltG.addColorStop(0,'#ffe4a6'); beltG.addColorStop(0.45,'#c9973f'); beltG.addColorStop(1,'#6f4d1d');
  ctx.fillStyle = beltG; rrect(-9.6,7.1,19.2,2,1); ctx.fill();
  ctx.fillStyle = '#f6e7ba'; rrect(-2,6.8,4,3.4,1.1); ctx.fill();
  ctx.fillStyle = 'rgba(90,60,20,0.5)'; rrect(-1.2,7.4,2.4,2.2,0.7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.7)'; rrect(-1.4,7.1,1.2,1,0.5); ctx.fill();

  // 躯干（三段胸甲）
  var torsoG = ctx.createLinearGradient(-11,-8,10,9);
  torsoG.addColorStop(0,'#4a708e'); torsoG.addColorStop(0.35, topC); torsoG.addColorStop(0.72,'#2a4257'); torsoG.addColorStop(1,'#101d28');
  ctx.fillStyle = torsoG; rrect(-11,-7.8,22,15.4,4.6); ctx.fill();
  ctx.fillStyle = 'rgba(190,235,255,0.12)';
  ctx.beginPath(); ctx.moveTo(-9.6,-6.8); ctx.lineTo(-1.6,-6.8); ctx.lineTo(-1.6,-2.4); ctx.lineTo(-7.4,-3.6); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath(); ctx.moveTo(2,-6.8); ctx.lineTo(9.6,-6.8); ctx.lineTo(8.4,-3.2); ctx.lineTo(2,-3.6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(6,14,20,0.6)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(-10,-2.6); ctx.lineTo(10,-2.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-9.4,2.8); ctx.lineTo(9.4,2.8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-1.2,-7.4); ctx.lineTo(-1.2,-3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(1.6,-7.4); ctx.lineTo(1.6,-3); ctx.stroke();
  ctx.fillStyle = 'rgba(0,0,0,0.26)'; rrect(-10.6,2.6,5,5,2); ctx.fill();
  ctx.strokeStyle = 'rgba(150,245,255,0.40)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(10.4,-6.4); ctx.lineTo(10.4,3.2); ctx.stroke();

  // 能量核心（多层 + 刻度环）
  var coreX = 0.4, coreY = -1.6;
  ctx.fillStyle = '#07131c'; ctx.beginPath(); ctx.arc(coreX,coreY,5.8,0,TAU); ctx.fill();
  ctx.strokeStyle = '#6e9bb8'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(coreX,coreY,5.6,0,TAU); ctx.stroke();
  ctx.strokeStyle = 'rgba(150,235,255,0.5)'; ctx.lineWidth = 0.7; ctx.beginPath(); ctx.arc(coreX,coreY,4.6,0,TAU); ctx.stroke();
  var corePulse = 0.8 + Math.sin(tick*0.11)*0.2;
  var coreG = ctx.createRadialGradient(coreX,coreY,0.4,coreX,coreY,4.9);
  coreG.addColorStop(0,'#ffffff'); coreG.addColorStop(0.3,'#a8fdff'); coreG.addColorStop(0.75,'#3ee2ff'); coreG.addColorStop(1,'rgba(40,200,255,0)');
  ctx.globalAlpha = corePulse; ctx.fillStyle = coreG;
  ctx.beginPath(); ctx.arc(coreX,coreY,4.9,0,TAU); ctx.fill(); ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(coreX,coreY,1.3,0,TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(180,250,255,0.7)'; ctx.lineWidth = 0.7;
  for(var ci=0;ci<8;ci++){
    var ca = tick*0.045 + ci*TAU/8;
    ctx.beginPath();
    ctx.moveTo(coreX+Math.cos(ca)*4.5, coreY+Math.sin(ca)*4.5);
    ctx.lineTo(coreX+Math.cos(ca)*5.5, coreY+Math.sin(ca)*5.5);
    ctx.stroke();
  }

  // 肩甲（双层 + 铆钉）
  for(var pi=0;pi<2;pi++){
    var px = pi===0 ? -10.8 : 10.8, pdir = pi===0 ? -1 : 1;
    var pg = ctx.createLinearGradient(px-2.5,-9,px+3,1.5);
    pg.addColorStop(0,'#5b82a0'); pg.addColorStop(0.5, topC); pg.addColorStop(1,'#132030');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.ellipse(px,-3.6,5.2,5.4,pdir*0.18,0,TAU); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.26)';
    ctx.beginPath(); ctx.ellipse(px,-0.6,4.6,2.6,pdir*0.18,0,Math.PI); ctx.fill();
    ctx.strokeStyle = 'rgba(170,245,255,0.45)'; ctx.lineWidth = 0.9;
    ctx.beginPath(); ctx.ellipse(px,-3.6,5.2,5.4,pdir*0.18,Math.PI*1.02,Math.PI*1.92); ctx.stroke();
    ctx.fillStyle = 'rgba(210,250,255,0.8)';
    ctx.beginPath(); ctx.arc(px-1.6,-6.2,0.7,0,TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(px+1.4,-5.2,0.5,0,TAU); ctx.fill();
  }

  // 前手臂（上臂 + 肘 + 前臂 + 手）
  ctx.fillStyle = '#294456'; rrect(-16.2,-2.2,5.2,5.2,2.2); ctx.fill();
  ctx.fillStyle = '#1b3142'; rrect(-15.8,2.2,4.6,3.2,1.6); ctx.fill();
  ctx.fillStyle = gloveC; rrect(-16,5,5,3.6,1.6); ctx.fill();
  ctx.fillStyle = 'rgba(180,240,255,0.16)'; ctx.fillRect(-14.2,-1.4,0.8,4);
  ctx.fillStyle = '#294456'; rrect(10.8,-2.2,5.2,5.2,2.2); ctx.fill();
  ctx.fillStyle = '#1b3142'; rrect(11,2.2,4.6,3.2,1.6); ctx.fill();
  ctx.fillStyle = gloveC; rrect(10.8,5,5,3.6,1.6); ctx.fill();
  ctx.fillStyle = 'rgba(140,245,255,0.35)'; rrect(10.2,-1.2,0.9,4.4,0.5); ctx.fill();

  // 头盔（分片）
  var helmG = ctx.createRadialGradient(-4,-20,1,0,-14.8,14);
  helmG.addColorStop(0,'#74a0bf'); helmG.addColorStop(0.35, hatC); helmG.addColorStop(0.75,'#1e3547'); helmG.addColorStop(1,'#0b1620');
  ctx.fillStyle = helmG; ctx.beginPath(); ctx.arc(0,-15,11,0,TAU); ctx.fill();
  ctx.fillStyle = 'rgba(200,240,255,0.13)';
  ctx.beginPath(); ctx.arc(0,-15,10.4,Math.PI*1.12,Math.PI*1.62); ctx.lineTo(-6.4,-9.4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath(); ctx.arc(0,-15,10.2,Math.PI*0.55,Math.PI*1.05); ctx.lineTo(-1,-6.6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(6,14,20,0.55)'; ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.arc(0,-15,9.6,Math.PI*1.14,Math.PI*1.74); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-10.4,-13); ctx.lineTo(-6.6,-9.2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(9.8,-13.6); ctx.lineTo(6.8,-9.6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0.6,-25.6); ctx.lineTo(0.6,-21.2); ctx.stroke();
  ctx.fillStyle = '#1b2f41';
  ctx.beginPath(); ctx.arc(-8.8,-14.6,3.3,0,TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(8.8,-14.6,3.3,0,TAU); ctx.fill();
  ctx.fillStyle = '#0c1a25';
  ctx.beginPath(); ctx.arc(-8.8,-14.6,2.1,0,TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(8.8,-14.6,2.1,0,TAU); ctx.fill();
  ctx.fillStyle = 'rgba(150,245,255,0.55)';
  ctx.beginPath(); ctx.arc(-8.8,-14.6,0.9,0,TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(8.8,-14.6,0.9,0,TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(210,250,255,0.5)'; ctx.lineWidth = 1.1;
  ctx.beginPath(); ctx.arc(0,-15,10.3,Math.PI*1.12,Math.PI*1.38); ctx.stroke();

  // 目镜（三层）
  ctx.fillStyle = '#050c12'; rrect(-6.2,-19,14.6,7,2.8); ctx.fill();
  ctx.strokeStyle = '#5d8298'; ctx.lineWidth = 0.7; rrect(-6.2,-19,14.6,7,2.8); ctx.stroke();
  var visG = ctx.createLinearGradient(-5.4,-15.5,8.2,-15.5);
  visG.addColorStop(0,'rgba(50,170,215,0.35)');
  visG.addColorStop(0.35,'#78f2ff');
  visG.addColorStop(1,'#f0ffff');
  ctx.fillStyle = visG; rrect(-5.2,-17.8,12.8,4.6,2.1); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.9)'; rrect(-3.8,-17,5,1.4,0.7); ctx.fill();
  var visPulse = 0.45 + Math.sin(tick*0.14)*0.2;
  ctx.globalAlpha = visPulse;
  ctx.fillStyle = 'rgba(130,245,255,0.55)'; rrect(-6,-18.6,14.2,6,2.6); ctx.fill();
  ctx.globalAlpha = 1;
  glowCircle(6.2,-15.5,3.4,'rgba(150,250,255,0.4)',0.8);

  var hat = run.gear.hat;
  if(hat){
    var hv = hat.uid % 3;
    if(hv === 0){
      ctx.fillStyle = hatC;
      ctx.beginPath(); ctx.moveTo(-2,-24); ctx.lineTo(-9,-33); ctx.lineTo(4,-25); ctx.closePath(); ctx.fill();
      glowCircle(-6,-31,2,'rgba(255,190,70,0.9)');
    } else if(hv === 1){
      ctx.strokeStyle = hatC; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(-3,-24); ctx.lineTo(-7,-33); ctx.moveTo(4,-24); ctx.lineTo(7,-32); ctx.stroke();
      glowCircle(-7,-34,1.8,'#ff8a5c'); glowCircle(7,-33,1.8,'#ff8a5c');
    } else {
      ctx.strokeStyle = 'rgba(255,200,120,0.75)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.ellipse(0,-28,8,3,0,0,TAU); ctx.stroke();
    }
  } else {
    ctx.strokeStyle = '#5b7f9c'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(-1,-25); ctx.lineTo(-4,-31); ctx.stroke();
    var blink2 = ((tick+20)%70) < 40;
    glowCircle(-4,-32,2.2, blink2?'#ff8a5c':'#5a3a30',0.95);
  }
  if(!P.onGround && P.vy < 1){
    ctx.globalAlpha = 0.85; ctx.fillStyle = '#7dfaff';
    ctx.beginPath(); ctx.moveTo(-14,7); ctx.lineTo(-10,7); ctx.lineTo(-12,15+Math.random()*5);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 0.5; ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.moveTo(-13.5,7); ctx.lineTo(-10.5,7); ctx.lineTo(-12,11+Math.random()*3);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();

  if(moving && Math.abs(P.vx) > 1.2){
    ctx.save();
    for(var di=0; di<3; di++){
      var ph2 = (P.anim*0.45 + di*2.1) % 6.28;
      var dx = -P.face * (8 + di*5) + Math.sin(ph2)*3;
      var dy = P.y + P.h - 2 - (di%2)*3;
      ctx.globalAlpha = 0.22 - di*0.05;
      ctx.fillStyle = di===0 ? '#9ffcff' : '#6f93a8';
      ctx.beginPath(); ctx.arc(dx, dy, 1.8 + (di===0?0.8:0), 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  var w = curWeapon();
  var ang = aimAngle();
  ctx.save(); ctx.translate(cx,cy+bob); ctx.rotate(ang);
  ctx.scale(0.76,0.76);
  ctx.translate(-1, 3);
  drawWeaponShape(w, P);
  ctx.restore();
}

/* 机库预览：实时装配外观 */
function rr2(c,x,y,w,h,r){
  r = Math.min(r, Math.abs(w)/2, Math.abs(h)/2);
  c.beginPath();
  c.moveTo(x+r,y); c.lineTo(x+w-r,y); c.quadraticCurveTo(x+w,y,x+w,y+r);
  c.lineTo(x+w,y+h-r); c.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
  c.lineTo(x+r,y+h); c.quadraticCurveTo(x,y+h,x,y+h-r);
  c.lineTo(x,y+r); c.quadraticCurveTo(x,y,x+r,y);
  c.closePath();
}
function glow2(c,x,y,r,color,a){
  var g = c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,color); g.addColorStop(1,'rgba(0,0,0,0)');
  c.globalAlpha = a===undefined?1:a; c.fillStyle = g;
  c.beginPath(); c.arc(x,y,r,0,TAU); c.fill(); c.globalAlpha = 1;
}
function drawDockMech(){
  var cv = document.getElementById('dockCanvas');
  if(!cv || !cv.getContext) return;
  var c2 = cv.getContext('2d');
  var CW = cv.width, CH = cv.height;
  c2.clearRect(0,0,CW,CH);
  var g = c2.createRadialGradient(CW/2,CH*0.62,8,CW/2,CH*0.62,CW*0.72);
  g.addColorStop(0,'rgba(42,132,172,0.20)'); g.addColorStop(1,'rgba(4,10,16,0)');
  c2.fillStyle = g; c2.fillRect(0,0,CW,CH);
  c2.strokeStyle = 'rgba(80,180,220,0.10)'; c2.lineWidth = 1;
  for(var gx=0;gx<CW;gx+=26){ c2.beginPath(); c2.moveTo(gx,0); c2.lineTo(gx,CH); c2.stroke(); }
  for(var gy=0;gy<CH;gy+=26){ c2.beginPath(); c2.moveTo(0,gy); c2.lineTo(CW,gy); c2.stroke(); }

  var s = 4.2, cx = CW/2, cy = CH*0.64 + Math.sin(tick*0.05)*2;
  var bootsC = gearTint('boots','#1d2c3a');
  var pantsC = gearTint('pants','#2c4152');
  var topC = gearTint('top','#33506a');
  var gloveC = gearTint('gloves','#3b5871');
  var hatC = gearTint('hat','#3b5871');
  c2.save(); c2.translate(cx,cy); c2.scale(s,s);
  // 地面光圈
  c2.save(); c2.scale(1/s,1/s);
  c2.strokeStyle = 'rgba(90,220,255,0.35)'; c2.lineWidth = 2;
  c2.beginPath(); c2.ellipse(0, 4, 52, 13, 0, 0, TAU); c2.stroke();
  c2.restore();
  // 背包
  c2.fillStyle = '#24384a'; rr2(c2,-16,-6,7,12,3); c2.fill();
  // 靴
  c2.fillStyle = bootsC; rr2(c2,-9,10,8,10,3); c2.fill(); rr2(c2,1,10,8,10,3); c2.fill();
  c2.fillStyle = 'rgba(255,255,255,0.16)'; c2.fillRect(-9,15,8,2); c2.fillRect(1,15,8,2);
  // 腿
  c2.fillStyle = pantsC; c2.fillRect(-6,3,5,8); c2.fillRect(1,3,5,8);
  // 手
  c2.fillStyle = gloveC; rr2(c2,-13,-2,5,7,2); c2.fill(); rr2(c2,9,-2,5,7,2); c2.fill();
  // 躯干
  c2.fillStyle = topC; rr2(c2,-11,-6,22,14,5); c2.fill();
  c2.fillStyle = 'rgba(255,255,255,0.10)'; rr2(c2,-11,-6,22,5,4); c2.fill();
  rr2(c2,-14,-7,6,8,2); c2.fill(); rr2(c2,9,-7,6,8,2); c2.fill();
  c2.fillStyle = 'rgba(255,190,70,0.85)'; c2.fillRect(-11,3,22,2);
  glow2(c2,0,0,7,'rgba(120,250,255,0.6)',0.9);
  // 头
  c2.fillStyle = hatC; c2.beginPath(); c2.arc(0,-14,10.5,0,TAU); c2.fill();
  c2.fillStyle = '#0a1723'; rr2(c2,0.5,-18,8.4,7,2.5); c2.fill();
  glow2(c2,5.2,-14.5,3.2,'rgba(141,250,255,0.9)',0.95);
  var hat = run.gear.hat;
  if(hat){
    var hv = hat.uid % 3;
    if(hv === 0){
      c2.fillStyle = hatC;
      c2.beginPath(); c2.moveTo(-2,-23); c2.lineTo(-9,-32); c2.lineTo(4,-24); c2.closePath(); c2.fill();
    } else if(hv === 1){
      c2.strokeStyle = hatC; c2.lineWidth = 1.8;
      c2.beginPath(); c2.moveTo(-3,-23); c2.lineTo(-7,-32); c2.moveTo(4,-23); c2.lineTo(7,-31); c2.stroke();
    } else {
      c2.strokeStyle = 'rgba(255,200,120,0.8)'; c2.lineWidth = 2;
      c2.beginPath(); c2.ellipse(0,-27,8,3,0,0,TAU); c2.stroke();
    }
  } else {
    c2.strokeStyle = '#5b7f9c'; c2.lineWidth = 1.6;
    c2.beginPath(); c2.moveTo(-1,-24); c2.lineTo(-4,-30); c2.stroke();
  }
  c2.restore();

  // 当前武器（1.6 倍放大，靠右）
  var w = curWeapon();
  if(w){
    c2.save(); c2.translate(cx + 96, cy - 60); c2.rotate(-0.12);
    c2.scale(1.9,1.9);
    // 复用手持武器造型：临时把全局绘制上下文切到预览画布
    var savedCtx = ctx;
    try{
      ctx = c2;
      drawWeaponShape(w, {muzzle:0});
    } finally {
      ctx = savedCtx;
    }
    c2.restore();
    c2.fillStyle = 'rgba(180,225,245,0.75)';
    c2.font = '600 10px "Microsoft YaHei",sans-serif';
    c2.fillText(w.name, cx + 66, cy - 42);
  }
  c2.fillStyle = 'rgba(140,190,215,0.55)';
  c2.font = '600 9.5px "Microsoft YaHei",sans-serif';
  c2.fillText('BOLT-7 · 实时装配预览', 8, 14);
}

function drawBullets(){
  var i, b;
  for(i=0;i<pbullets.length;i++){
    b = pbullets[i];
    if(b.kind === 'saw'){
      ctx.save(); ctx.translate(b.x,b.y); ctx.rotate(tick*0.4);
      ctx.fillStyle = b.color;
      ctx.beginPath();
      for(var t=0;t<10;t++){
        var a = t/10*TAU, rr = (t%2===0)?b.r:b.r*1.5;
        if(t===0) ctx.moveTo(Math.cos(a)*rr,Math.sin(a)*rr);
        else ctx.lineTo(Math.cos(a)*rr,Math.sin(a)*rr);
      }
      ctx.closePath(); ctx.fill();
      ctx.restore(); continue;
    }
    if(b.kind === 'missile'){
      ctx.save(); ctx.translate(b.x,b.y); ctx.rotate(Math.atan2(b.vy,b.vx));
      ctx.fillStyle = b.color; rrect(-8,-4,16,8,3); ctx.fill();
      ctx.fillStyle = '#ffe9a8'; ctx.fillRect(8,-2,5,4);
      ctx.globalAlpha = 0.4; ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(-10,0,7,0,TAU); ctx.fill();
      ctx.globalAlpha = 1; ctx.restore(); continue;
    }
    if(b.kind === 'grenade'){
      ctx.save(); ctx.translate(b.x,b.y); ctx.rotate(tick*0.2);
      ctx.fillStyle = b.color; ctx.beginPath(); ctx.arc(0,0,b.r,0,TAU); ctx.fill();
      ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.arc(0,0,b.r*2,0,TAU); ctx.fill();
      ctx.globalAlpha = 1; ctx.restore(); continue;
    }
    if(b.kind === 'flame'){
      ctx.globalAlpha = 0.75; ctx.fillStyle = b.color;
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r*(0.6+Math.random()*0.5),0,TAU); ctx.fill();
      ctx.globalAlpha = 0.35; ctx.fillStyle = '#ffe9a8';
      ctx.beginPath(); ctx.arc(b.x,b.y,b.r*0.55,0,TAU); ctx.fill();
      ctx.globalAlpha = 1; continue;
    }
    ctx.globalAlpha = 0.28; ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(b.x,b.y,b.r*2.3,0,TAU); ctx.fill();
    ctx.globalAlpha = 0.55; ctx.strokeStyle = b.color; ctx.lineWidth = b.r*0.9;
    ctx.beginPath(); ctx.moveTo(b.x,b.y);
    ctx.lineTo(b.x-b.vx*(b.wide?2.6:1.5), b.y-b.vy*(b.wide?2.6:1.5)); ctx.stroke();
    ctx.globalAlpha = 1; ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(b.x,b.y,b.r*0.8,0,TAU); ctx.fill();
  }
  for(i=0;i<ebullets.length;i++){
    b = ebullets[i];
    ctx.globalAlpha = 0.32; ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(b.x,b.y,b.r*2.1,0,TAU); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = b.color;
    ctx.beginPath(); ctx.arc(b.x,b.y,b.r,0,TAU); ctx.fill();
    ctx.fillStyle = '#fff2d6';
    ctx.beginPath(); ctx.arc(b.x,b.y,b.r*0.42,0,TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMines(){
  if(!player) return;
  var nearest = null, nd = 1e9;
  var pcx = player.x+player.w/2, pcy = player.y+player.h/2;
  for(var i=0;i<mines.length;i++){
    var m = mines[i];
    var blink = (m.blink%36) < 18;
    var cx = m.x+m.w/2, cy = m.y+m.h/2;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(cx, cy+m.h/2+1, m.w*0.55, 2.6, 0, 0, TAU); ctx.fill();
    metalFace(m.x, m.y, m.w, m.h, {seam: 0});
    ctx.strokeStyle = 'rgba(120,160,192,0.55)'; ctx.lineWidth = 1;
    rrect(m.x, m.y, m.w, m.h, 4); ctx.stroke();
    ctx.strokeStyle = 'rgba(200,225,245,0.22)'; ctx.lineWidth = 1;
    rrect(m.x+3, m.y+3, m.w-6, m.h-6, 3); ctx.stroke();
    boltAt(m.x+4, m.y+4, 1.1); boltAt(m.x+m.w-4, m.y+4, 1.1);
    boltAt(m.x+4, m.y+m.h-4, 1.1); boltAt(m.x+m.w-4, m.y+m.h-4, 1.1);
    if(blink) softGlow(cx, cy, 8, 'rgba(255,90,100,0.45)');
    ctx.beginPath(); ctx.arc(cx, cy, 2.6, 0, TAU);
    ctx.fillStyle = blink ? '#ff6b76' : '#5a2530'; ctx.fill();
    var d = dist(pcx,pcy,cx,cy);
    if(d < nd){ nd = d; nearest = m; }
  }
  if(nearest && nd < 220){
    ctx.font = '700 8px "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,170,170,0.92)';
    ctx.fillText('己方地雷', nearest.x+nearest.w/2, nearest.y-6);
    ctx.textAlign = 'left';
  }
}

function drawLevelPillar(){
  if(levelPillarT <= 0) return;
  var a = levelPillarT / 72;
  var hgt = 300 + (1-a)*150;
  var w = levelPillarW * (0.55 + (1-a)*1.15);
  var bx = levelPillarX, by = levelPillarBase;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  var g = ctx.createLinearGradient(0, by-hgt, 0, by);
  g.addColorStop(0, 'rgba(210,245,255,0)');
  g.addColorStop(0.42, 'rgba(220,246,255,' + (0.10 + 0.30*a) + ')');
  g.addColorStop(1, 'rgba(255,255,255,' + (0.55*a) + ')');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(bx-w/2, by);
  ctx.lineTo(bx-w*0.26, by-hgt);
  ctx.lineTo(bx+w*0.26, by-hgt);
  ctx.lineTo(bx+w/2, by);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,' + (0.65*a) + ')';
  ctx.fillRect(bx-w*0.09, by-hgt*0.92, w*0.18, hgt*0.92);
  ctx.strokeStyle = 'rgba(255,255,255,' + (0.7*a) + ')';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(bx, by-2, w*1.35, w*0.42, 0, 0, TAU); ctx.stroke();
  ctx.restore();
}
function drawEffects(){
  for(var i=0;i<effects.length;i++){
    var ef = effects[i];
    var a = ef.life/ef.max;
    if(ef.kind === 'beam'){
      ctx.globalAlpha = a;
      ctx.strokeStyle = ef.color; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(ef.x1,ef.y1); ctx.lineTo(ef.x2,ef.y2); ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(ef.x1,ef.y1); ctx.lineTo(ef.x2,ef.y2); ctx.stroke();
      ctx.globalAlpha = 1;
    } else if(ef.kind === 'chain'){
      ctx.globalAlpha = a;
      ctx.strokeStyle = ef.color; ctx.lineWidth = 3;
      ctx.beginPath();
      for(var p=1;p<ef.pts.length;p++){
        var a1 = ef.pts[p-1], a2 = ef.pts[p];
        ctx.moveTo(a1.x,a1.y);
        for(var s=1;s<=3;s++){
          var t = s/3;
          ctx.lineTo(a1.x+(a2.x-a1.x)*t + (s<3?rand(-6,6):0), a1.y+(a2.y-a1.y)*t + (s<3?rand(-6,6):0));
        }
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    } else if(ef.kind === 'bossboom'){
      var bt = 1 - a;
      var brad = ef.r * (0.35 + bt * 2.3);
      ctx.globalAlpha = a;
      ctx.strokeStyle = 'rgba(255,205,130,' + (a*0.9) + ')';
      ctx.lineWidth = 6*a + 2;
      ctx.beginPath(); ctx.arc(ef.x, ef.y, brad, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,' + (a*0.8) + ')';
      ctx.lineWidth = 2.5*a + 1;
      ctx.beginPath(); ctx.arc(ef.x, ef.y, brad*0.72, 0, TAU); ctx.stroke();
      ctx.fillStyle = 'rgba(255,' + Math.round(150+90*a) + ',70,' + (a*0.45) + ')';
      ctx.beginPath(); ctx.arc(ef.x, ef.y, brad*0.5, 0, TAU); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  for(var j=0;j<pendingBeams.length;j++){
    var pb = pendingBeams[j];
    ctx.globalAlpha = 0.25 + (pb.t%10<5?0.25:0);
    ctx.strokeStyle = '#ff5964'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(pb.x1,pb.y1); ctx.lineTo(pb.x2,pb.y2); ctx.stroke();
    ctx.globalAlpha = 1;
  }
}

function drawParticles(){
  for(var i=0;i<particles.length;i++){
    var p = particles[i];
    var a = clamp(p.life/p.max,0,1);
    ctx.globalAlpha = p.kind==='smoke' ? a*0.35 : a;
    ctx.fillStyle = p.color;
    if(p.kind === 'smoke'){
      ctx.beginPath(); ctx.arc(p.x,p.y,p.s*(0.6+(1-a)*0.9),0,TAU); ctx.fill();
    } else {
      ctx.fillRect(p.x-p.s/2,p.y-p.s/2,p.s,p.s);
    }
  }
  ctx.globalAlpha = 1;
}

function drawDmgTexts(){
  if(!dmgTexts.length) return;
  ctx.textAlign = 'center';
  ctx.font = '800 12px "Microsoft YaHei",system-ui,sans-serif';
  for(var i=0;i<dmgTexts.length;i++){
    var d = dmgTexts[i];
    ctx.globalAlpha = Math.min(1, d.life/14);
    ctx.fillStyle = d.color;
    ctx.fillText(d.txt, d.x, d.y);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'left';
}
var vigCache = {key:'', cv:null};
function vigCanvas(){
  var key = W + 'x' + H;
  if(vigCache.key === key && vigCache.cv) return vigCache.cv;
  var cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  var c = cv.getContext('2d');
  var vg = c.createRadialGradient(W/2,H/2,H*0.34,W/2,H/2,H*0.95);
  vg.addColorStop(0,'rgba(0,0,0,0)');
  vg.addColorStop(1,'rgba(0,0,0,0.55)');
  c.fillStyle = vg; c.fillRect(0,0,W,H);
  vigCache.key = key; vigCache.cv = cv;
  return cv;
}
function drawVignette(){
  // 暗角同样是全屏径向渐变，缓存后逐帧贴图
  ctx.drawImage(vigCanvas(), 0, 0, W, H);
  if(hurtFxT > 0){
    var a = hurtFxT/26;
    var side = hurtFxDir > 0
      ? ctx.createLinearGradient(0,0,W*0.42,0)
      : ctx.createLinearGradient(W,0,W*0.58,0);
    side.addColorStop(0,'rgba(255,64,74,'+(0.46*a)+')');
    side.addColorStop(1,'rgba(255,64,74,0)');
    ctx.fillStyle = side; ctx.fillRect(0,0,W,H);
  }
  if(scanPattern && !PERF.lowFx){
    ctx.globalAlpha = 0.1; ctx.fillStyle = scanPattern; ctx.fillRect(0,0,W,H);
    ctx.globalAlpha = 1;
  }
}

/* ============================================================
   21. HUD
   ============================================================ */
function drawAchPopup(){
  var a = achPopup;
  if(!a || a.t <= 0) return;
  var font = FONT_UI;
  var y = (paT > 0 ? 78 : 30);
  var w = 430, x = (W-w)/2;
  var alpha = a.t < 20 ? a.t/20 : 1;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.fillStyle = 'rgba(18,14,4,0.92)'; rrect(x,y,w,42,8); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.font = '800 13px ' + font; ctx.fillStyle = '#ffd166'; ctx.textAlign = 'left';
  ctx.fillText('★ 成就解锁', x+14, y+17);
  ctx.font = '800 14px ' + font; ctx.fillStyle = '#fff4c2';
  ctx.fillText(a.n, x+92, y+17);
  ctx.font = '600 10.5px ' + font; ctx.fillStyle = 'rgba(255,240,190,0.68)';
  ctx.fillText(a.d, x+14, y+33);
  ctx.restore();
}

function fitHudText(str, maxW){
  if(ctx.measureText(str).width <= maxW) return str;
  var s = str;
  while(s.length > 1 && ctx.measureText(s + '…').width > maxW) s = s.slice(0, -1);
  return s + '…';
}

/* 左上角技能图标：共用机体能量，不再单独画能量条 */
function drawSkillIcons(){
  if(!run || !run.skillSlots) return;
  var owned = false;
  for(var k in SKILL_DEFS){ if(hasSkill(k)) owned = true; }
  if(!owned) return;
  var font = FONT_UI;
  ctx.textAlign = 'left';
  var x0 = 12, y0 = 128, size = 34, gap = 8;
  var ratio = player ? clamp(player.energy/100, 0, 1) : 1;
  var ready = !player || player.energy > 0.01;
  for(var s=0;s<4;s++){
    var id = run.skillSlots[s];
    var def = id ? (SKILL_DEFS[id] || {name:id, color:'#9ffcff'}) : null;
    var bx = x0 + s*(size+gap);
    ctx.fillStyle = 'rgba(5,14,22,0.7)';
    rrect(bx, y0, size, size, 8); ctx.fill();
    ctx.strokeStyle = def ? (ready ? 'rgba(125,250,255,0.5)' : 'rgba(255,150,120,0.55)') : 'rgba(60,100,125,0.42)';
    ctx.lineWidth = 1.2;
    if(!def) ctx.setLineDash([4,3]);
    ctx.stroke();
    ctx.setLineDash([]);
    if(!def){
      ctx.font = '800 11px ' + font; ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(95,145,175,0.7)';
      ctx.fillText(SKILL_KEY_LABELS[s], bx+size/2, y0+size/2+4);
      ctx.textAlign = 'left';
      continue;
    }
    ctx.beginPath();
    ctx.strokeStyle = ready ? '#7dfaff' : '#ff9a7a';
    ctx.lineWidth = 2.4;
    ctx.arc(bx+size/2, y0+size/2, 12, -Math.PI/2, -Math.PI/2 + Math.PI*2*ratio);
    ctx.stroke();
    if(id === 'jetpack'){
      ctx.fillStyle = ready ? '#dff8ff' : '#8fa8b6';
      rrect(bx+size/2-4, y0+11, 8, 12, 3); ctx.fill();
      ctx.fillStyle = ready ? '#ffd166' : '#a06a3a';
      ctx.beginPath();
      ctx.moveTo(bx+size/2-3, y0+23); ctx.lineTo(bx+size/2+3, y0+23);
      ctx.lineTo(bx+size/2, y0+28); ctx.closePath(); ctx.fill();
    } else if(id === 'shield'){
      ctx.fillStyle = ready ? '#d6e4ff' : '#8fa8b6';
      ctx.beginPath();
      ctx.moveTo(bx+size/2, y0+9);
      ctx.lineTo(bx+size-9, y0+14);
      ctx.lineTo(bx+size-11, y0+23);
      ctx.quadraticCurveTo(bx+size/2, y0+30, bx+11, y0+23);
      ctx.lineTo(bx+9, y0+14);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = ready ? '#8fb4ff' : '#5b7284'; ctx.lineWidth = 1.2; ctx.stroke();
    } else {
      ctx.fillStyle = def.color || '#9ffcff';
      ctx.font = '800 13px ' + font; ctx.textAlign = 'center';
      ctx.fillText(String(def.name || '?').slice(0,1), bx+size/2, y0+23);
      ctx.textAlign = 'left';
    }
    if(player && player.jetOn && id === 'jetpack'){
      ctx.globalAlpha = 0.55 + Math.sin(tick*0.3)*0.4;
      ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3;
      rrect(bx-2, y0-2, size+4, size+4, 10); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if(player && player.shieldOn && id === 'shield'){
      ctx.globalAlpha = 0.55 + Math.sin(tick*0.3)*0.4;
      ctx.strokeStyle = '#8fb4ff'; ctx.lineWidth = 3;
      rrect(bx-2, y0-2, size+4, size+4, 10); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    ctx.font = '800 9px ' + font; ctx.fillStyle = 'rgba(255,246,200,0.95)';
    ctx.fillText(SKILL_KEY_LABELS[s], bx+3, y0+10);
    ctx.font = '700 9px ' + font; ctx.fillStyle = 'rgba(200,230,245,0.82)';
    ctx.fillText(fitHudText(def.name || id, size+5), bx, y0+size+11);
  }
}

function drawHUD(){
  var P = player;
  var font = FONT_UI;

  ctx.fillStyle = 'rgba(5,14,22,0.72)';
  rrect(12,12,232,112,10); ctx.fill();
  ctx.strokeStyle = 'rgba(80,200,235,0.34)'; ctx.lineWidth = 1; ctx.stroke();

  ctx.font = '700 12px ' + font; ctx.textAlign = 'left'; ctx.fillStyle = '#dff6ff';
  ctx.fillText('机体完整度', 24, 32);
  var pips = Math.ceil(P.hp/ (maxHp()/5));
  for(var i=0;i<5;i++){
    var px = 24+i*36;
    ctx.fillStyle = i < pips ? (P.hp <= maxHp()*0.4 ? '#ff6b6b' : '#4ff0ff') : 'rgba(255,255,255,0.1)';
    rrect(px,38,30,9,3); ctx.fill();
  }
  ctx.font = '700 12px ' + font; ctx.fillStyle = '#dff6ff'; ctx.fillText('能量', 24, 66);
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; rrect(58,58,172,9,4); ctx.fill();
  var ew = 172*(P.energy/100);
  var eg = ctx.createLinearGradient(58,0,230,0);
  eg.addColorStop(0,'#ffb347'); eg.addColorStop(1,'#ffe9a8');
  ctx.fillStyle = eg;
  if(ew > 2){ rrect(58,58,ew,9,4); ctx.fill(); }
  ctx.font = '700 10px ' + font; ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(225,242,255,0.86)';
  ctx.fillText(Math.round(P.energy) + '%', 230, 66);
  ctx.textAlign = 'left';

  var w = curWeapon();
  ctx.font = '800 12px ' + font; ctx.fillStyle = w.color;
  ctx.fillText(fitHudText(w.name, 200), 24, 90);
  ctx.font = '600 10px ' + font; ctx.fillStyle = 'rgba(190,220,235,0.7)';
  ctx.fillText('Lv.' + run.lvl + ' · 伤害 ' + w.dmg + ' · 耗能 ' + w.cost + ' · 弹丸 ' + (w.pellets||1), 24, 105);
  if(P.part){
    var pki = PART_KINDS[P.part.kind] || PART_KINDS.thruster;
    ctx.font = '700 10px ' + font; ctx.fillStyle = pki.c;
    ctx.fillText('零件 · ' + pki.n + ' ' + Math.ceil(P.part.t/60) + 's', 24, 119);
  }

  /* 武器库 */
  var cols = 5, cellW = 74, cellH = 18;
  for(var k=0;k<run.weapons.length;k++){
    var ww = run.weapons[k];
    var col = k%cols, row = (k/cols)|0;
    var bx = 16+col*cellW, by = (TOUCH.on ? 196 : H-104)+row*(cellH+4);
    var act = (ww.uid === P.weapon);
    ctx.fillStyle = act ? 'rgba(50,190,225,0.24)' : 'rgba(6,16,24,0.72)';
    rrect(bx,by,cellW-5,cellH,4); ctx.fill();
    if(act){ ctx.strokeStyle = 'rgba(120,240,255,0.85)'; ctx.lineWidth = 1.3; ctx.stroke(); }
    ctx.font = '700 9.5px ' + font;
    ctx.fillStyle = act ? '#dff8ff' : 'rgba(190,220,235,0.62)';
    var slot = k < 9 ? (k+1) : (k === 9 ? '0' : '·');
    ctx.fillText(slot + ' ' + ww.short, bx+4, by+12.5);
  }

  ctx.textAlign = 'right';
  ctx.font = '700 11.5px ' + font; ctx.fillStyle = 'rgba(207,234,250,0.92)';
  var modeTag = run.endless ? ('无尽第 ' + run.endless + ' 波 · ') : (run.daily ? '每日挑战 · ' : '');
  ctx.fillText(modeTag + D().n + ' · 第 ' + (levelIndex+1) + ' / 20 关 · ' + (level ? LEVEL_DEFS[levelIndex].n : ''), W-20, 34);
  ctx.font = '700 22px ' + font; ctx.fillStyle = '#cdf3ff';
  ctx.fillText(String(score).padStart(5,'0'), W-20, 62);
  ctx.font = '600 10.5px ' + font; ctx.fillStyle = 'rgba(170,210,230,0.82)';
  ctx.fillText('得分 · 击破 ' + kills + ' · 装备 ' + run.inventory.length, W-20, 78);
  ctx.fillStyle = '#ffd166'; ctx.font = '800 12px ' + font;
  ctx.fillText('废料 ' + run.scrap, W-20, 94);
  if(combo > 1 && comboT > 0){
    ctx.font = '800 16px ' + font; ctx.fillStyle = '#ffd166';
    ctx.fillText('连击 x' + combo, W-20, 114);
  }
  ctx.fillStyle = 'rgba(160,205,225,0.55)'; ctx.font = '600 10px ' + font;
  ctx.fillText('M 静音', W-20, 130);
  drawSkillIcons();
  ctx.textAlign = 'left';

  if(level && level.objective && (state === 'playing' || state === 'paused')){
    var obj = level.objective;
    var oy = ((boss && boss.active && !boss.dead) ? 74 : 30) + (paT > 0 ? 34 : 0);
    var oc = obj.done ? '#7dffb0' : (obj.failed ? 'rgba(255,120,120,0.72)' : '#8fe6ff');
    ctx.textAlign = 'center';
    ctx.font = '700 12px ' + font; ctx.fillStyle = oc;
    ctx.fillText('可选目标 · ' + objectiveHUDText(), W/2, oy);
    ctx.font = '600 10px ' + font; ctx.fillStyle = 'rgba(170,215,235,0.7)';
    ctx.fillText(obj.desc, W/2, oy+12);
    ctx.textAlign = 'left';
  }

  if(level && state === 'playing' && player){
    var lockRemain = level.type === 'boss' ? ((boss && !boss.dead) ? 1 : 0) : enemies.length;
    if(lockRemain > 0 && ((exitX || levelW) - (player.x + player.w/2)) < 560){
      ctx.textAlign = 'center';
      ctx.font = '800 12px ' + font; ctx.fillStyle = '#ffd166';
      ctx.fillText('出口锁定 · 剩余 ' + lockRemain + ' 个目标', W/2, H-104);
      ctx.textAlign = 'left';
    }
  }

  var bw2 = 280, bx2 = (W-bw2)/2, by2 = H-22;  var bw2 = 280, bx2 = (W-bw2)/2, by2 = H-22;
  ctx.fillStyle = 'rgba(4,12,20,0.5)'; rrect(bx2-10,by2-10,bw2+20,20,10); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)'; rrect(bx2,by2-3,bw2,6,3); ctx.fill();
  var pr = level && level.type === 'run' ? clamp(player.x/(exitX||levelW),0,1) : clamp(player.x/levelW,0,1);
  var pg = ctx.createLinearGradient(bx2,0,bx2+bw2,0);
  pg.addColorStop(0,'#3fd8ff'); pg.addColorStop(1,'#7dffb0');
  ctx.fillStyle = pg; rrect(bx2,by2-3,Math.max(3,bw2*pr),6,3); ctx.fill();
  ctx.fillStyle = '#eafcff';
  ctx.beginPath(); ctx.arc(bx2+bw2*pr,by2,4.5,0,TAU); ctx.fill();
  ctx.fillStyle = (level && level.type === 'boss') ? ((boss && boss.dead)?'#7dffb0':'#ff5964') : '#8fe6ff';
  ctx.beginPath(); ctx.arc(bx2+bw2,by2,4,0,TAU); ctx.fill();

  if(boss && boss.active && !boss.dead){
    var bbw = 430, bbx = (W-bbw)/2, bby = 30;
    ctx.fillStyle = 'rgba(5,14,22,0.78)';
    rrect(bbx-12,bby-16,bbw+24,36,8); ctx.fill();
    ctx.font = '800 12px ' + font; ctx.textAlign = 'center'; ctx.fillStyle = '#ffb7a0';
    ctx.fillText(boss.title, W/2, bby-2);
    ctx.textAlign = 'left';
    ctx.fillStyle = 'rgba(255,255,255,0.12)'; rrect(bbx,bby+4,bbw,8,4); ctx.fill();
    var hpr = clamp(boss.hp/boss.maxHp,0,1);
    var bg2 = ctx.createLinearGradient(bbx,0,bbx+bbw,0);
    bg2.addColorStop(0,'#ff5964'); bg2.addColorStop(1,'#ffb347');
    ctx.fillStyle = bg2;
    if(hpr > 0.005){ rrect(bbx,bby+4,bbw*hpr,8,4); ctx.fill(); }
  }

  if(elapsed < 460 && state === 'playing'){
    ctx.globalAlpha = clamp((460-elapsed)/160,0,0.82);
    ctx.font = '600 10px ' + font; ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(175,215,235,0.9)';
    ctx.fillText('A/D 移动　空格 跳跃　Z/X/C 技能　左键 射击　1-9/0 换武器　F 合成台', W/2, H-56);
    if(!TOUCH.on){
      ctx.font = '700 10px ' + font; ctx.fillStyle = 'rgba(255,180,120,0.92)';
      ctx.fillText('键盘无响应？把输入法切到英文（Shift）再试', W/2, H-40);
    }
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }

  if(toastT > 0 && toastText){
    ctx.globalAlpha = clamp(toastT/40,0,1);
    ctx.font = '700 13px ' + font; ctx.textAlign = 'center';
    var tw = ctx.measureText(toastText).width;
    ctx.fillStyle = 'rgba(4,12,20,0.72)';
    rrect(W/2-tw/2-14,122,tw+28,26,7); ctx.fill();
    ctx.strokeStyle = 'rgba(110,235,255,0.35)'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = '#bff7ff';
    ctx.fillText(toastText, W/2, 139);
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }
}

function drawSkillFx(){
  if(!skillFx) return;
  var def = SKILL_DEFS[skillFx.id];
  if(!def) return;
  var p = 1 - skillFx.t/skillFx.max;
  var fade = Math.min(1,p*8) * Math.min(1,skillFx.t/26);
  var w = 480, h = 154, x = (W-w)/2, y = 142;
  ctx.save(); ctx.globalAlpha = fade;
  ctx.globalCompositeOperation = 'lighter';
  for(var i=0;i<3;i++){
    var rr = 30 + p*210 + i*24;
    ctx.strokeStyle = 'rgba(125,250,255,' + (0.34*(1-p)) + ')';
    ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(W/2,H/2-10,rr,0,TAU); ctx.stroke();
  }
  ctx.globalCompositeOperation = 'source-over';
  var glow = ctx.createRadialGradient(W/2,H/2-10,4,W/2,H/2-10,190);
  glow.addColorStop(0,'rgba(125,250,255,0.20)'); glow.addColorStop(1,'rgba(125,250,255,0)');
  ctx.fillStyle = glow; ctx.fillRect(x-40,y-40,w+80,h+80);
  ctx.fillStyle = 'rgba(4,14,22,0.88)'; rrect(x,y,w,h,10); ctx.fill();
  ctx.strokeStyle = '#7dfaff'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = 'rgba(125,250,255,0.07)';
  for(var l=0;l<h;l+=8) ctx.fillRect(x,y+l,w,1);
  ctx.textAlign = 'left';
  ctx.font = '800 11px ' + FONT_UI; ctx.fillStyle = '#8fe6ff';
  ctx.fillText('MODULE ACQUIRED // SKILL', x+20, y+30);
  ctx.font = '900 36px ' + FONT_UI; ctx.fillStyle = '#e9ffff';
  ctx.fillText(def.name, x+20, y+78);
  ctx.font = '600 11px ' + FONT_UI; ctx.fillStyle = 'rgba(190,225,240,0.8)';
  ctx.fillText('按住技能键 · 持续消耗能量', x+20, y+102);
  ctx.font = '700 10px ' + FONT_UI; ctx.fillStyle = '#ffd166';
  ctx.fillText(skillFx.source === 'boss' ? 'Boss 核心回收 · 已装载' : '稀有信号 · 已装载', x+20, y+126);
  ctx.strokeStyle = 'rgba(255,209,102,.5)'; ctx.beginPath();
  ctx.moveTo(x+w-120,y+24); ctx.lineTo(x+w-20,y+24); ctx.stroke();
  ctx.restore();
}

function render(){
  ctx.setTransform(window.SP_VIEW.scale,0,0,window.SP_VIEW.scale,window.SP_VIEW.ox,window.SP_VIEW.oy);
  ctx.clearRect(0,0,W,H);
  if(!level){ return; }

  drawBackground();

  var sx = shake > 0.6 ? rand(-shake,shake) : 0;
  var sy = shake > 0.6 ? rand(-shake,shake) : 0;

  ctx.save();
  ctx.translate(-Math.round(cam.x)+sx, sy);
  drawPits();
  drawGrounds();
  drawPlatforms();
  drawExit();
  for(var b=0;b<benches.length;b++) drawBench(benches[b]);
  if(shop) drawShop(shop);
  drawHazards();
  drawTraps();
  drawItems();
  drawEnemies();
  drawBoss();
  drawMines();
  drawPlayer();
  drawShieldFx();
  drawLevelPillar();
  drawBullets();
  drawEffects();
  drawDmgTexts();
  drawParticles();
  ctx.restore();

  drawVignette();

  if(state === 'playing' || state === 'paused' || state === 'dying') drawHUD();
  if(state === 'clear' || state === 'victory'){
    var _want = (state === 'victory' || levelIndex >= LEVEL_DEFS.length-1) ? 'victory' : 'clear';
    var _el = document.getElementById(screens[_want]);
    if(_el && !_el.classList.contains('show')) showScreen(_want);
  }
  if(achPopup) drawAchPopup();
  if(state === 'playing' || state === 'paused') drawPA();
  if(state === 'playing') drawGearPrompt();

  if(activePanel === 'char' && !dockArtOn) drawDockMech();
  if(activePanel === 'codex') drawCodexFigure();
  if(skillFx) drawSkillFx();

  if(flashScreen > 0){
    ctx.fillStyle = 'rgba(190,240,255,' + (flashScreen/34*0.55) + ')';
    ctx.fillRect(0,0,W,H);
  }
}

/* ============================================================
   22. 界面构建 / 主循环
   ============================================================ */
function buildLevelGrid(){
  var grid = document.getElementById('levelGrid');
  if(!grid) return;
  clearNode(grid);
  var cleared = 0;
  for(var i=0;i<LEVEL_DEFS.length;i++){
    var b = document.createElement('button');
    var isBoss = LEVEL_DEFS[i].type === 'boss';
    var best = save.best ? save.best['l'+(i+1)] : 0;
    if(best) cleared++;
    b.className = 'lvl' + (isBoss?' boss':'') + (best?' cleared':'');
    b.textContent = String(i+1) + (isBoss?' B':'');
    if((i+1) > save.unlocked){ b.classList.add('locked'); b.disabled = true; }
    else b.addEventListener('click', (function(idx){ return function(){ startRun(idx); }; })(i));
    grid.appendChild(b);
  }
  var unlocked = Math.min(LEVEL_DEFS.length, save.unlocked || 1);
  var u = document.getElementById('titleUnlock');
  if(u) u.textContent = '已解锁 ' + unlocked + ' / ' + LEVEL_DEFS.length + (cleared ? ' · 通关 ' + cleared : '');
  var uf = document.getElementById('unlockFill');
  if(uf) uf.style.width = Math.max(2, Math.round(unlocked / LEVEL_DEFS.length * 100)) + '%';
}

document.getElementById('startBtn').addEventListener('click', function(){ if(!tutSeen()) openTutorial(true); else startRun(0); });
(function(){
  var th = document.getElementById('titleHeroImg');
  if(th && window.ART_PACK) th.src = window.ART_PACK.bolt7 || '';
})();
document.getElementById('titleLoadBtn').addEventListener('click', function(){ openPanel('save','title'); });
document.getElementById('statsBtn').addEventListener('click', function(){ openPanel('stats','title'); });
document.getElementById('evoBtn').addEventListener('click', evolveWeapon);
document.getElementById('statsBack').addEventListener('click', function(){
  activePanel = null; state = 'title'; showScreen('title');
});
var diffBtns = document.querySelectorAll ? document.querySelectorAll('#diffRow .diff') : [];
Array.prototype.forEach.call(diffBtns, function(b){
  b.addEventListener('click', function(){ setDiff(b.getAttribute('data-d')); });
});
document.getElementById('resumeBtn').addEventListener('click', togglePause);
document.getElementById('pauseCharBtn').addEventListener('click', function(){ openPanel('char','pause'); });
document.getElementById('pauseFusionBtn').addEventListener('click', function(){
  if(nearBench()) openPanel('fusion','pause');
  else toast('需要靠近场景中的合成台（F）');
});
document.getElementById('pauseSaveBtn').addEventListener('click', function(){ openPanel('save','pause'); });
document.getElementById('pauseRestartBtn').addEventListener('click', function(){ retryLevel(false); });
document.getElementById('pauseQuitBtn').addEventListener('click', quitToTitle);
var settingsBtn=document.getElementById('settingsBtn'); if(settingsBtn) settingsBtn.addEventListener('click', function(){ openSettings('title'); });
  var pauseSettingsBtn=document.getElementById('pauseSettingsBtn'); if(pauseSettingsBtn) pauseSettingsBtn.addEventListener('click', function(){ openSettings('pause'); });
  var settingsBack=document.getElementById('settingsBack'); if(settingsBack) settingsBack.addEventListener('click', closeSettings);
document.getElementById('charBack').addEventListener('click', closePanel);
document.getElementById('galleryBtn').addEventListener('click', function(){ openPanel('gallery','title'); });
document.getElementById('pauseGalleryBtn').addEventListener('click', function(){ openPanel('gallery','pause'); });
document.getElementById('galleryBack').addEventListener('click', closePanel);
document.getElementById('gdClose').addEventListener('click', closeGalleryViewer);
document.getElementById('gdPrev').addEventListener('click', function(){ stepGallery(-1); });
document.getElementById('gdNext').addEventListener('click', function(){ stepGallery(1); });
document.getElementById('gdArtBtn').addEventListener('click', function(){ setGalleryLive(false); });
document.getElementById('gdLiveBtn').addEventListener('click', function(){ setGalleryLive(true); });
document.getElementById('gViewer').addEventListener('click', function(e){
  if(e.target === this) closeGalleryViewer();
});
[['gTabAll','all'],['gTabHero','主角'],['gTabEnemy','敌人'],['gTabBoss','Boss']].forEach(function(pair){
  var b = document.getElementById(pair[0]);
  if(b) b.addEventListener('click', function(){ galleryFilter = pair[1]; renderGallery(); });
});
document.getElementById('sellJunk').addEventListener('click', sellJunkGear);
document.getElementById('fusionBack').addEventListener('click', closePanel);
document.getElementById('saveBack').addEventListener('click', function(){
  if(panelFrom === 'title'){ activePanel = null; state = 'title'; showScreen('title'); }
  else closePanel();
});
document.getElementById('fusionClearBtn').addEventListener('click', function(){ fusionPick = []; renderFusion(); });
document.getElementById('fusionDoBtn').addEventListener('click', doFusion);
document.getElementById('fusionPreview').addEventListener('click', function(e){
  if(!fusionFx) return;
  var t = e.target;
  if(t && String(t.className || '').indexOf('fxOk') >= 0){
    clearFusionFx();
    if(activePanel === 'fusion') renderFusion();
  }
});
document.getElementById('shopBack').addEventListener('click', closePanel);
document.getElementById('nextBtn').addEventListener('click', nextLevel);
document.getElementById('clearQuitBtn').addEventListener('click', quitToTitle);
document.getElementById('retryBtn').addEventListener('click', function(){ retryLevel(true); });
document.getElementById('overQuitBtn').addEventListener('click', quitToTitle);
document.getElementById('againBtn').addEventListener('click', function(){ startRun(0); });
document.getElementById('victoryQuitBtn').addEventListener('click', quitToTitle);

if(document.getElementById('saveInfo')){
  document.getElementById('saveInfo').textContent = '手动 3 槽 + 每关自动存档（写入浏览器本地）';
}

/* ---------- v2.3 新手引导 ---------- */
var TUT_KEY = 'steelPulseTutV1';
var tutStartFlag = false, tutIdx = 0;
var TUT_STEPS = [
  {t:'移动与跳跃', b:'用 A / D 或 ← / → 左右移动，按 空格 跳跃；空中可二段跳。右键冲刺（耗能 6）；移动端用左侧摇杆与「跳 / 冲」键。', k:['A / D 移动','空格 跳跃','右键 冲刺']},
  {t:'开火与换枪', b:'按住 J 或鼠标左键开火，按 Q 或数字键切换武器。武器可在合成台融合强化。', k:['J 开火','Q 换枪']},
  {t:'拾取与装备', b:'走到地面装备/武器上会提示，按 F 拾取或装备；靠近商店或合成台按 F 交互。', k:['F 拾取 / 交互']},
  {t:'技能模块', b:'获得技能后可在机库把技能分配到 Z / X / C / Shift 四档；喷气背包默认 Shift，按住飞行；护盾按一下开/关。', k:['Z / X / C / Shift 技能']},
  {t:'清场开门 · 通关', b:'每关需清空所有敌人（Boss 关击破 Boss）后，右侧出口才能解锁，走进出口即可通关。', k:['清场 → 出口']}
];
function tutSeen(){ try{ return localStorage.getItem(TUT_KEY) === '1'; }catch(e){ return false; } }
function setTutSeen(){ try{ localStorage.setItem(TUT_KEY,'1'); }catch(e){} }
function renderTut(){
  var s = TUT_STEPS[tutIdx];
  document.getElementById('tutStepChip').textContent = 'STEP ' + (tutIdx+1) + ' / ' + TUT_STEPS.length;
  document.getElementById('tutTitle').textContent = s.t;
  document.getElementById('tutBody').textContent = s.b;
  var kh = '';
  for(var i=0;i<s.k.length;i++) kh += '<span>' + s.k[i] + '</span>';
  document.getElementById('tutKeys').innerHTML = kh;
  document.getElementById('tutNext').textContent = tutIdx >= TUT_STEPS.length-1 ? '开始任务' : '下一步';
}
function openTutorial(startAfter){
  tutStartFlag = !!startAfter;
  tutIdx = 0;
  renderTut();
  var o = document.getElementById('tutOverlay');
  if(o){ o.classList.add('on'); o.setAttribute('aria-hidden','false'); }
  SFX.equip();
}
function closeTutorial(){
  setTutSeen();
  var o = document.getElementById('tutOverlay');
  if(o){ o.classList.remove('on'); o.setAttribute('aria-hidden','true'); }
  var go = tutStartFlag;
  tutStartFlag = false;
  if(go){ startRun(0); }
}
function tutNext(){
  if(tutIdx >= TUT_STEPS.length-1){ closeTutorial(); return; }
  tutIdx++; renderTut(); SFX.equip();
}
document.getElementById('tutNext').addEventListener('click', tutNext);
document.getElementById('tutSkip').addEventListener('click', closeTutorial);
var tutorialBtn = document.getElementById('tutorialBtn');
if(tutorialBtn) tutorialBtn.addEventListener('click', function(){ openTutorial(false); });

/* ---------- v2.3 首页更新日志 ---------- */
var VERSION_LOG = [
  {v:'v2.12', d:'2026-12-06', items:[
    '角色设定集「实机」视图重做：复用关卡绘制链，补背光、地面接触影、浮尘与扫描线',
    '实机视图改为循环动画，指示灯、能量核心、旋翼与活塞真正在动',
    '主角实机补齐武器并调整持枪角度，露出胸口核心']},
  {v:'v2.11', d:'2026-12-06', items:[
    '跳跃与喷气分离：跳跃不再触发喷气，喷气只由技能键控制',
    '新增第 4 技能键 Shift，喷气背包默认装入 Shift，可在机库改配',
    '右键冲刺：消耗 6 点能量，初始可用；移动端新增「冲」键',
    '新增护盾技能：第 5 关 Boss 必掉，开/关切换，受击按伤害耗能、闲置缓慢耗能',
    '修复通关后胜利界面不可见：胜利层改为绝对定位覆盖舞台']},
  {v:'v2.10', d:'2026-12-06', items:[
    '全局隐藏滚动条：机库中栏、整页滚动、背包与属性列表不再出现浅色白条',
    '滚动能力保留，滚轮 / 触摸拖动照常',
    '版本动态面板同步去掉细滚动条，改用边缘渐隐提示']},
  {v:'v2.9', d:'2026-12-06', items:[
    '首页新增常驻「版本动态」面板，更新日志不用点开就能看到',
    '按版本分组展示改动，最新版本带「最新」标记，面板内部可滚动',
    '移除「更新日志 ▾」折叠按钮，标题栏直接显示当前版本号']},
  {v:'v2.8', d:'2026-12-06', items:[
    '机库按舞台缩放比自动切换三栏 / 双栏 / 单栏，窄屏不再挤压重叠',
    '窄屏内容超高改为整页滚动，标题与可用点数滚动时固定可见',
    '属性加点行重排：进度条自适应，「+」按钮完整可见可点击',
    '中栏可独立滚动，技能模块与属性加点不再被裁掉']},
  {v:'v2.7', d:'2026-12-06', items:[
    '融合重制：13 种融合原型，组合不同、手感各异',
    '结果五档随机：崩解 / 畸变 / 稳定 / 精工 / 神铸，有惊喜也有悲剧',
    '名字改为科幻生成：不再拼接基础武器名，随原型与融合代数变化',
    '进化改为觉醒，同样生成新的科幻名并继续强化',
    '合成前预兆显示五档概率与可能形态']},
  {v:'v2.6', d:'2026-12-06', items:[
    '移除没用的「下」虚拟键，下跳改为摇杆向下 + 跳跃',
    '射击角度跟随摇杆方向：上推向上打、斜推斜向打，能打到空中的敌人',
    '摇杆回中后按水平朝向射击，转身跟随瞄准方向']},
  {v:'v2.5', d:'2026-12-06', items:[
    '触屏按钮加大并往中间收拢，更贴合握持手势',
    '摇杆 / 开火 / 技能 / 交互重新分区排列，互不重叠',
    '射击方向跟随人物朝向：向左走就朝左打，向右走朝右打',
    '人物在走动与起跳时都会转身，不再只朝一个方向']},
  {v:'v2.4', d:'2026-12-06', items:[
    '触屏虚拟按键仅在游戏中显示，不再遮挡标题与面板',
    '开火 / 跳跃 / 技能按住后手指滑出仍持续生效，支持多指',
    '按键加入按下缩放高亮与短震动反馈',
    '按钮适配刘海与底部安全区，技能 / 交互 / 开火不重叠',
    '交互键随场景显示 装备 / 商店 / 合成 且动作一致',
    '抑制长按菜单、选中与双击缩放']},
  {v:'v2.3', d:'2026-12-06', items:[
    '拾取新武器不再自动切换，保留当前武器',
    '屏幕震动默认关闭（旧存档自动迁移）',
    '机库 / 装备槽 / 商店的装备名按品质上色',
    '技能可在机库自由分配到 Z / X / C 槽位',
    '升级时角色出现白色光柱特效',
    'Boss 死亡爆炸为冲击环 + 碎块 / 火花 / 烟尘粒子',
    '通关加入「恭喜通关」庆祝与彩带',
    '新增新手引导与首页更新日志',
    'Boss 出口统一与场景材质写实化',
    '手机端性能优化、默认全屏、虚拟按键']},
  {v:'v2.2', d:'2026-12-05', items:[
    '机库重排、设置中心、随机融合与 Boss 强化',
    '十六项成就、成就弹条与完美共鸣',
    '角色设定集单文件、机器人主视觉与 66px 大标题']}
];
function renderVerLog(){
  var host = document.getElementById('verLog');
  if(!host) return;
  var h = '';
  VERSION_LOG.forEach(function(e, i){
    h += '<div class="vEntry' + (i === 0 ? ' latest' : '') + '"><div class="vHead">' +
      '<span class="vTag">' + e.v + '</span>' +
      (i === 0 ? '<span class="vNew">最新</span>' : '') +
      '<span class="vDate">' + e.d + '</span></div><ul>';
    e.items.forEach(function(it){ h += '<li>' + it + '</li>'; });
    h += '</ul></div>';
  });
  host.innerHTML = h;
  host.scrollTop = 0;
  var cur = document.getElementById('logCur');
  if(cur) cur.textContent = VERSION_LOG[0].v;
  var cnt = document.getElementById('logCount');
  if(cnt) cnt.textContent = VERSION_LOG.length;
  var tlVer = document.getElementById('tlVer');
  if(tlVer) tlVer.textContent = VERSION_LOG[0].v;
}
renderVerLog();

buildLevelGrid();
syncDiffUI();
renderDailyBtn();
run.weapons = [makeWeapon(0), makeWeapon(1), makeWeapon(2)];
run.hp = maxHp();
loadLevel(0);
state = 'title';
showScreen('title');

loadSettings(); applySettings();
var last = 0, acc = 0, STEP = 1/60;
var loopErrCount = 0;
function loop(t){
  try{
    if(!last) last = t;
    var dt = (t-last)/1000;
    last = t;
    if(dt > 0.1) dt = 0.1;
    acc += dt;
    var guard = 0;
    while(acc >= STEP && guard < 5){ update(); acc -= STEP; guard++; }
    if(acc > STEP) acc = 0;
    render();
  }catch(err){
    loopErrCount++;
    if(loopErrCount === 1 || loopErrCount % 240 === 0){
      try{ console.error('[STEEL PULSE] 运行异常已跳过', err); }catch(e2){}
      try{ toast('已跳过一处运行异常，游戏继续'); }catch(e3){}
    }
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

})();

} catch (e) { SP_SHIM.reportFatal(e); }
})();
