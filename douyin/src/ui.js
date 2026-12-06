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
