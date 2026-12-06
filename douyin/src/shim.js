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
