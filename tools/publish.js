#!/usr/bin/env node
'use strict';

/*
 * publish.js — 钢铁脉冲发布前置流水线
 *
 * 职责：校验主文件 → 同步到 dist-web/index.html → 报告同步状态
 * 不负责：真正按下"发布"（那是 WorkBuddy 内置 sites_deploy，仅 AI 侧可调）
 *
 * 用法：
 *   node tools/publish.js                校验 + 同步 + 提示可以发布
 *   node tools/publish.js --check        只校验，不同步
 *   node tools/publish.js --sync         校验 + 同步（git hook 静默调用）
 *   node tools/publish.js --install-hook 安装 post-commit 自动同步钩子
 *   node tools/publish.js --force        校验失败也强行同步（最后手段，会打印警告）
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'steel-pulse-factory.html');
const DIST_DIR = path.join(ROOT, 'dist-web');
const DIST = path.join(DIST_DIR, 'index.html');

// ---- 阈值 ----
const MIN_BYTES = 1.0 * 1024 * 1024;   // 低于 1MB 说明丢了立绘/大段代码
const MAX_BYTES = 6.0 * 1024 * 1024;   // 超过 6MB 说明误塞了未压缩素材

/*
 * 必需符号：按"当前版本该在的那一组"检查，不是历史全集。
 * 教训：v2.2 把 spawnClearGate/drawClearGate 重构为 openBossExit + 共用出口门，
 * 拿旧备份当基准会误报。改动架构时同步更新本表。
 */
const REQUIRED = [
  ['function update(',        '主循环 update'],
  ['function render(',        '主循环 render'],
  ['function levelClear',     '通关结算'],
  ['function checkExit',      '出口判定'],
  ['function bossDie',        'Boss 击破处理'],
  ['function openBossExit',   'Boss 出口解锁'],
  ['function fuseWeapons',    '武器融合'],
  ['function drawExit',       '出口门绘制'],
  ['steelPulseSaveV3',        '进度存档键'],
  ['steelPulseSlotsV1',       '槽位存档键'],
  ['steelPulseSetV1',         '设置存档键'],
];

// 必须为 0 的：调试钩子残留。历史上出现过注入 __SP.tp() 截图后忘记移除。
const FORBIDDEN = [
  ['__SP',        '调试钩子 __SP'],
  ['DEBUG-HOOK',  '调试钩子 DEBUG-HOOK'],
];

const results = [];
function pass(name, detail) { results.push({ ok: true,  name, detail }); }
function fail(name, detail) { results.push({ ok: false, name, detail }); }

// ---------- 0. git 干净度（发布必须是已提交版本） ----------
// 教训（2026-12-06）：另一进程在写主文件时，脚本把半成品同步进了 dist-web。
// 发布出去的必须可追溯，不能是某个进程正在读写的中间态。
(function gitClean() {
  let out;
  try {
    out = execFileSync('git', ['-C', ROOT, 'status', '--porcelain', '--', 'steel-pulse-factory.html'],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
  } catch (e) {
    fail('git 状态', '无法读取（不是仓库或 git 不可用）');
    return;
  }
  if (!out) pass('git 状态', '主文件与最近提交一致');
  else fail('git 状态', '主文件有未提交改动 —— 先提交再发布，或确认后加 --force：\n      ' + out);
})();


// ---------- 1. 文件存在与体量 ----------
let html = '';
if (!fs.existsSync(SRC)) {
  fail('主文件存在', SRC + ' 不存在');
} else {
  html = fs.readFileSync(SRC, 'utf8');
  const bytes = Buffer.byteLength(html, 'utf8');
  const mb = (bytes / 1048576).toFixed(2);
  if (bytes < MIN_BYTES)      fail('文件体量', mb + ' MB 偏小（应 ≥ 1.00 MB），可能丢失立绘或大段逻辑');
  else if (bytes > MAX_BYTES) fail('文件体量', mb + ' MB 偏大（应 ≤ 6.00 MB），检查是否误塞素材');
  else                        pass('文件体量', mb + ' MB');
}

if (!html) { reportAndExit(); }

// ---------- 2. 外部资源引用（零外链硬约束） ----------
// 只查 src=/href= 属性开头就是协议的；data: 里的 xmlns 不算外链。
const ext = [];
const attrRe = /\b(?:src|href)\s*=\s*["']\s*(https?:)?\/\//gi;
let m;
while ((m = attrRe.exec(html)) !== null) {
  const snippet = html.slice(Math.max(0, m.index - 10), m.index + 60).replace(/\s+/g, ' ');
  ext.push(snippet);
}
if (ext.length === 0) pass('零外部链接', '未发现 src/href 外链');
else fail('零外部链接', '发现 ' + ext.length + ' 处：\n      · ' + ext.slice(0, 3).join('\n      · '));

// ---------- 3. HTML 骨架 ----------
if (/<\/html>\s*$/i.test(html) || /<\/html>/i.test(html)) pass('HTML 结构', '</html> 存在');
else fail('HTML 结构', '缺少 </html>，文件可能被截断');

const openScript  = (html.match(/<script\b/gi)  || []).length;
const closeScript = (html.match(/<\/script>/gi) || []).length;
if (openScript === closeScript && openScript > 0) pass('script 配对', openScript + ' 开 / ' + closeScript + ' 闭');
else fail('script 配对', openScript + ' 开 / ' + closeScript + ' 闭，标签不成对');

// ---------- 4. 必需符号 ----------
const missSym = REQUIRED.filter(function (it) { return html.indexOf(it[0]) < 0; });
if (missSym.length === 0) pass('必需符号', REQUIRED.length + ' 项全部命中');
else fail('必需符号', '缺失：' + missSym.map(function (i) { return i[1] + ' (' + i[0] + ')'; }).join('、'));

// ---------- 5. 调试钩子残留 ----------
const residue = [];
FORBIDDEN.forEach(function (it) { if (html.indexOf(it[0]) >= 0) residue.push(it[1]); });
if (residue.length === 0) pass('调试钩子', '干净');
else fail('调试钩子', '残留：' + residue.join('、'));

// ---------- 6. JS 语法检查（最值钱的一项：拦住白屏） ----------
(function syntaxCheck() {
  const blocks = [];
  const re = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  let k, n = 0;
  while ((k = re.exec(html)) !== null) { n++; blocks.push({ idx: n, code: k[1] }); }
  if (!blocks.length) { fail('JS 语法', '未找到内联 script'); return; }

  const tmpDir = path.join(ROOT, '.tmp');
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });

  const bad = [];
  blocks.forEach(function (b) {
    // 空块或纯数据块（ART_PACK 之类）照样校验，语法错一样会白屏
    const f = path.join(tmpDir, 'syntax-' + b.idx + '.js');
    fs.writeFileSync(f, b.code, 'utf8');
    try {
      execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' });
    } catch (e) {
      const msg = (e.stderr || e.stdout || '').toString().trim().split('\n').slice(0, 6).join('\n      ');
      bad.push('# ' + b.idx + ':\n      ' + msg);
    }
  });
  // 清理临时文件
  blocks.forEach(function (b) {
    const f = path.join(tmpDir, 'syntax-' + b.idx + '.js');
    try { fs.unlinkSync(f); } catch (e) {}
  });

  if (bad.length === 0) pass('JS 语法', blocks.length + ' 个 script 块全部通过 node --check');
  else fail('JS 语法', '语法错误：\n      ' + bad.join('\n      '));
})();

// ---------- 汇总 ----------
const failures = results.filter(function (r) { return !r.ok; });
const args = process.argv.slice(2);
const checkOnly = args.includes('--check');
const silentSync = args.includes('--sync');
const force = args.includes('--force');
const installHook = args.includes('--install-hook');

function printReport() {
  const line = '─'.repeat(52);
  console.log(line);
  results.forEach(function (r) {
    console.log((r.ok ? '  ✅ ' : '  ❌ ') + r.name.padEnd(12, '　') + ' ' + r.detail);
  });
  console.log(line);
}

function sha(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function reportAndExit() {
  printReport();
  if (failures.length) {
    console.error('\n校验未通过，共 ' + failures.length + ' 项。未同步，线上不会更新。');
    process.exit(1);
  }
  process.exit(0);
}

// ---------- 执行 ----------
if (installHook) {
  installPostCommitHook();
  process.exit(0);
}

if (checkOnly) {
  printReport();
  if (failures.length) process.exit(1);
  console.log('校验通过。');
  process.exit(0);
}

if (failures.length && !force) {
  printReport();
  console.error('\n校验未通过，共 ' + failures.length + ' 项 —— 已阻止同步，线上保持原样。');
  console.error('修好后再跑；确需强行同步用 --force。');
  process.exit(1);
}

// 同步
if (!fs.existsSync(DIST_DIR)) fs.mkdirSync(DIST_DIR, { recursive: true });

let changed = false;
if (fs.existsSync(DIST)) {
  const a = sha(SRC), b = sha(DIST);
  changed = a !== b;
}

fs.copyFileSync(SRC, DIST);
const bytes = fs.statSync(DIST).size;
const mb = (bytes / 1048576).toFixed(2);

if (!silentSync) {
  printReport();
  if (failures.length && force) {
    console.log('⚠️  强制同步：以上 ' + failures.length + ' 项未通过，线上可能有问题。');
  }
  console.log(changed
    ? '📦 已同步：dist-web/index.html（' + mb + ' MB）内容有更新'
    : '📦 已同步：dist-web/index.html（' + mb + ' MB，内容与上次一致）');
  console.log('');
  console.log('下一步：在这个对话里说「发布」，由小铃铛调用发布工具推上线。');
  console.log('（发布工具只在 AI 侧可调，脚本无法代替这一步。）');
} else {
  // hook 模式：只在有变化时吱一声，避免每次提交都刷屏
  if (changed) console.log('[publish] 已同步 dist-web/index.html —— 记得让 AI 发布上线');
}

// ---------- git post-commit 钩子 ----------
function installPostCommitHook() {
  const gitDir = path.join(ROOT, '.git');
  if (!fs.existsSync(gitDir)) { console.error('不是 git 仓库，跳过钩子安装'); return; }
  const hookPath = path.join(gitDir, 'hooks', 'post-commit');
  const hookBody = [
    '#!/bin/sh',
    '# 由 tools/publish.js --install-hook 写入：提交后自动同步发布副本',
    '# 仅当本次提交包含主文件时才同步，避免纯文档提交反复告警',
    'cd "' + ROOT.replace(/\\/g, '/') + '" || exit 0',
    'if git diff-tree --no-commit-id --name-only -r HEAD | grep -qx "steel-pulse-factory.html"; then',
    '  if ! node "tools/publish.js" --sync >/dev/null; then',
    '    echo "" >&2',
    '    echo "[publish] ⚠️ 自动同步未执行（主文件校验未通过）。线上仍是上一版。" >&2',
    '    echo "[publish]    查看原因：node tools/publish.js --check" >&2',
    '  fi',
    'fi',
    '',
  ].join('\n');
  fs.writeFileSync(hookPath, hookBody, { mode: 0o755 });
  try { fs.chmodSync(hookPath, 0o755); } catch (e) {}
  console.log('✅ 已安装 post-commit 钩子：每次 git commit 后自动同步 dist-web/');
}
