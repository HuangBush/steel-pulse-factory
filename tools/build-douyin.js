#!/usr/bin/env node
'use strict';

/*
 * build-douyin.js —— 生成抖音小游戏工程产物
 *
 * 做什么：
 *   1. 从 steel-pulse-factory.html 抽出主脚本（唯一游戏引擎 IIFE）
 *   2. 只改两处渲染适配点（画布尺寸、逻辑坐标变换），换成整屏 + 等比留边
 *   3. 拼接 shim.js（DOM/BOM 适配）+ ui.js（Canvas 界面层）+ 引擎，输出 douyin/game.js
 *   4. 用 node --check 校验语法
 *
 * 用法：node tools/build-douyin.js
 *
 * 注意：主文件改动后需要重新执行本脚本；若两处补丁点匹配数不为 1，脚本直接失败，
 *       提示引擎结构已变化，避免生成一个静默错位的产物。
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'steel-pulse-factory.html');
const SHIM = path.join(ROOT, 'douyin', 'src', 'shim.js');
const UI = path.join(ROOT, 'douyin', 'src', 'ui.js');
const OUT = path.join(ROOT, 'douyin', 'game.js');

function fail(msg) {
  console.error('❌ ' + msg);
  process.exit(1);
}
function must1(hay, needle, label) {
  const n = hay.split(needle).length - 1;
  if (n !== 1) fail(`补丁点「${label}」匹配 ${n} 次（应为 1 次），引擎结构可能已变化，先确认再改脚本`);
}

const html = fs.readFileSync(SRC, 'utf8');

function extractEngine(htmlText, label) {
  const open = htmlText.lastIndexOf('<script>');
  const close = htmlText.lastIndexOf('</script>');
  if (open < 0 || close < 0 || close <= open) throw new Error('没找到引擎 <script> 块');
  const body = htmlText.slice(open + '<script>'.length, close);
  if (body.indexOf('steelPulseSaveV3') < 0) throw new Error('抽出的脚本里没有存档键，可能抽错了 <script> 块');
  const tmp = path.join(os.tmpdir(), 'sp-engine-check.js');
  fs.writeFileSync(tmp, body, 'utf8');
  try {
    execFileSync('node', ['--check', tmp], { stdio: 'pipe' });
  } catch (e) {
    throw new Error(`${label} 主脚本语法检查未通过：` + (e.stderr ? e.stderr.toString().split('\n').slice(0, 4).join(' ') : e.message));
  }
  return body;
}

let engine;
try {
  engine = extractEngine(html, '工作区 steel-pulse-factory.html');
} catch (e) {
  // 工作区文件可能正被其他会话编辑到中间状态，回退到已提交版本
  let headHtml = '';
  try {
    headHtml = execFileSync('git', ['show', 'HEAD:steel-pulse-factory.html'], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  } catch (e2) {
    fail('工作区主文件有语法错误，且无法读取 HEAD 版本：' + (e2.message || e2));
  }
  console.warn('⚠️ 工作区 steel-pulse-factory.html 语法不完整（dirty/编辑中），已改用 HEAD 已提交版本构建。');
  try {
    engine = extractEngine(headHtml, 'HEAD steel-pulse-factory.html');
  } catch (e3) {
    fail(e3.message || String(e3));
  }
}

// ---- 补丁 1：画布缓冲区铺满整屏 ----
const oldSize = /canvas\.width\s*=\s*Math\.round\(W\*dpr\);\s*canvas\.height\s*=\s*Math\.round\(H\*dpr\);/;
if (!oldSize.test(engine)) fail('补丁点「fit() 画布尺寸」没匹配，引擎结构可能已变化');
engine = engine.replace(oldSize,
  'canvas.width = window.SP_VIEW.bw; canvas.height = window.SP_VIEW.bh;');

// ---- 补丁 2：逻辑坐标 → 整屏等比留边 ----
must1(engine, 'ctx.setTransform(dpr,0,0,dpr,0,0);', 'render 变换');
engine = engine.replace('ctx.setTransform(dpr,0,0,dpr,0,0);',
  'ctx.setTransform(window.SP_VIEW.scale,0,0,window.SP_VIEW.scale,window.SP_VIEW.ox,window.SP_VIEW.oy);');

const banner =
  '/* 本文件由 tools/build-douyin.js 生成，不要手改。\n' +
  ' * 源：steel-pulse-factory.html（引擎） + douyin/src/shim.js + douyin/src/ui.js\n' +
  ' * 重新生成：node tools/build-douyin.js\n' +
  ' */\n';

const bundle = [
  banner,
  '(function () {\n',
  fs.readFileSync(SHIM, 'utf8'),
  '\n\ntry {\n',
  fs.readFileSync(UI, 'utf8'),
  '\n\n/* ===== 以下为网页版引擎原文（仅两处渲染适配点已替换） ===== */\n',
  engine,
  '\n} catch (e) { SP_SHIM.reportFatal(e); }\n',
  '})();\n'
].join('');

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, bundle, 'utf8');

try {
  execFileSync('node', ['--check', OUT], { stdio: 'pipe' });
} catch (e) {
  fail('语法检查未通过：\n' + (e.stderr ? e.stderr.toString() : e.message));
}

const kb = (Buffer.byteLength(bundle, 'utf8') / 1024).toFixed(0);
console.log('✅ 已生成 douyin/game.js（' + kb + ' KB，语法通过）');
console.log('   下一步：用抖音开发者工具打开 douyin/ 目录，填自己的小游戏 AppID 后编译预览。');
