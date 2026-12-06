'use strict';
/**
 * 《钢铁脉冲》宣传片流水线 · 公共库
 * 零外部依赖：只用 Node 内置模块 + 全局安装的 playwright / ffmpeg。
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const { execSync, spawn } = require('child_process');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp3': 'audio/mpeg',
  '.md': 'text/markdown; charset=utf-8'
};

/* ---------- 本地静态服务器（file:// 下 WebAudio 会被限制，走 http 更稳） ---------- */
function serve(root, port) {
  const base = path.resolve(root);
  return new Promise((resolve, reject) => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(String(req.url || '/').split('?')[0]);
      if (p === '/') p = '/index.html';
      const file = path.resolve(path.join(base, p));
      if (file !== base && !file.startsWith(base + path.sep)) {
        res.writeHead(403); res.end('forbidden'); return;
      }
      fs.readFile(file, (err, buf) => {
        if (err) { res.writeHead(404); res.end('not found'); return; }
        res.writeHead(200, {
          'Content-Type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream',
          'Cache-Control': 'no-store'
        });
        res.end(buf);
      });
    });
    srv.on('error', reject);
    srv.listen(port, '127.0.0.1', () => resolve({ server: srv, url: 'http://127.0.0.1:' + port + '/' }));
  });
}

/* ---------- 定位全局 node_modules（playwright 装在全局） ---------- */
function globalNodeModules() {
  try { return execSync('npm root -g', { encoding: 'utf8' }).trim(); } catch (e) { return ''; }
}
function requirePlaywright() {
  const root = globalNodeModules();
  if (!root) throw new Error('找不到全局 node_modules，无法加载 playwright');
  return require(path.join(root, 'playwright'));
}

/* ---------- 定位 ffmpeg / ffprobe（winget 装的 Gyan.FFmpeg 不在 PATH） ---------- */
function wingetPkgRoots() {
  const roots = [];
  const local = process.env.LOCALAPPDATA;
  if (local) roots.push(path.join(local, 'Microsoft', 'WinGet', 'Packages'));
  try {
    for (const u of fs.readdirSync('C:\\Users\\Public')) {
      roots.push(path.join('C:\\Users\\Public', u, 'AppData', 'Local', 'Microsoft', 'WinGet', 'Packages'));
    }
  } catch (e) { /* 没权限就算了 */ }
  return roots;
}
const SKIP_DIRS = ['node_modules', '.git', 'preview', '.tmp', 'WindowsApps', '$recycle.bin', 'System Volume Information'];

/** 校验 ffmpeg 是否带齐我们需要的编码器 / 采集设备（剪映等阉割版要排除） */
function ffmpegCapable(bin) {
  try {
    const enc = execSync('"' + bin + '" -hide_banner -encoders 2>&1', { encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
    const dev = execSync('"' + bin + '" -hide_banner -devices 2>&1', { encoding: 'utf8', windowsHide: true, maxBuffer: 8 * 1024 * 1024 });
    return /libx264/.test(enc) && /gdigrab/.test(dev);
  } catch (e) { return false; }
}

/** 带深度限制的递归查找（win / 深度 9 足够覆盖 winget 的多层用户目录） */
function walkFind(name, root, maxDepth) {
  const target = name.toLowerCase() + '.exe';
  let found = null;
  const walk = (dir, depth) => {
    if (found || depth > maxDepth) return;
    let items;
    try { items = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const it of items) {
      if (found) return;
      const p = path.join(dir, it.name);
      if (it.isDirectory()) {
        if (SKIP_DIRS.indexOf(it.name) >= 0) continue;
        walk(p, depth + 1);
      } else if (it.name.toLowerCase() === target) {
        found = p;
        return;
      }
    }
  };
  try { walk(root, 0); } catch (e) { /* ignore */ }
  return found;
}

/** 收集 ffmpeg 候选：winget 布局优先，其次有限深度递归 */
function ffmpegCandidates() {
  const out = [];
  const roots = [];
  const local = process.env.LOCALAPPDATA;
  if (local) roots.push(path.join(local, 'Microsoft', 'WinGet', 'Packages'));
  for (const base of ['C:\\Users\\Public', 'C:\\Users']) {
    let users = [];
    try { users = fs.readdirSync(base); } catch (e) { continue; }
    for (const u of users) {
      roots.push(path.join(base, u, 'AppData', 'Local', 'Microsoft', 'WinGet', 'Packages'));
      // 沙箱用户目录：C:\Users\Public\<vendor>\<hash>\AppData\Local\Microsoft\WinGet\Packages
      let subs = [];
      try { subs = fs.readdirSync(path.join(base, u)); } catch (e) {}
      for (const s of subs) {
        roots.push(path.join(base, u, s, 'AppData', 'Local', 'Microsoft', 'WinGet', 'Packages'));
      }
    }
  }
  for (const root of roots) {
    let entries;
    try { entries = fs.readdirSync(root); } catch (e) { continue; }
    for (const e of entries) {
      if (!/^Gyan\.FFmpeg/i.test(e)) continue;
      let subs;
      try { subs = fs.readdirSync(path.join(root, e)); } catch (err) { continue; }
      for (const s of subs) {
        const p = path.join(root, e, s, 'bin', 'ffmpeg.exe');
        if (fs.existsSync(p)) out.push(p);
      }
    }
  }
  for (const [r, d] of [['C:\\Users\\Public', 9], [path.join(local || 'C:\\Windows', 'Microsoft', 'WinGet'), 8], ['C:\\Program Files', 4], ['D:\\Apps', 4]]) {
    if (!r || !fs.existsSync(r)) continue;
    const hit = walkFind('ffmpeg', r, d);
    if (hit) out.push(hit);
  }
  try {
    const p = execSync('where ffmpeg', { encoding: 'utf8' }).split(/\r?\n/)[0].trim();
    if (p && fs.existsSync(p)) out.push(p);
  } catch (e) { /* not in PATH */ }
  return out.filter((v, i, a) => a.indexOf(v) === i);
}

let cachedFfmpeg = null;
function findBinary(name) {
  if (name !== 'ffmpeg' && cachedFfmpeg) {
    const cand = path.join(path.dirname(cachedFfmpeg), name + '.exe');
    if (fs.existsSync(cand)) return cand;
  }
  if (process.env['FFMPEG_PATH']) {
    const base = path.dirname(process.env['FFMPEG_PATH']);
    const cand = path.join(base, name + '.exe');
    if (fs.existsSync(cand)) return cand;
  }
  if (name === 'ffmpeg') {
    for (const c of ffmpegCandidates()) {
      if (ffmpegCapable(c)) { cachedFfmpeg = c; return c; }
    }
    const any = ffmpegCandidates()[0];
    if (any) return any; // 降级：让调用方自己报错
    throw new Error('找不到 ffmpeg：请 winget install Gyan.FFmpeg，或设置 FFMPEG_PATH');
  }
  for (const c of ffmpegCandidates()) {
    const cand = path.join(path.dirname(c), name + '.exe');
    if (fs.existsSync(cand)) return cand;
  }
  try {
    const p = execSync('where ' + name, { encoding: 'utf8' }).split(/\r?\n/)[0].trim();
    if (p && fs.existsSync(p)) return p;
  } catch (e) { /* not in PATH */ }
  throw new Error('找不到 ' + name);
}

/* ---------- ffmpeg 封装 ---------- */
function runFfmpeg(bin, args, opts) {
  return new Promise((resolve, reject) => {
    const p = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'], ...(opts || {}) });
    let err = '';
    p.stderr.on('data', d => { err += d.toString(); });
    p.on('error', reject);
    p.on('close', code => {
      if (code === 0) resolve({ code, err });
      else reject(new Error('ffmpeg 退出码 ' + code + '\n' + err.slice(-2000)));
    });
  });
}

/* ---------- 用 ffprobe 量时长 ---------- */
function probeDuration(bin, file) {
  try {
    const out = execFileSyncUtf8(bin, ['-v', 'error', '-show_entries', 'format=duration', '-of', 'default=nw=1:nk=1', file]);
    return parseFloat(String(out).trim());
  } catch (e) { return 0; }
}
function execFileSyncUtf8(bin, args) {
  return execSync('"' + bin + '" ' + args.map(a => /[\s"]/.test(a) ? '"' + a.replace(/"/g, '\\"') + '"' : a).join(' '), {
    encoding: 'utf8', windowsHide: true
  });
}

function ensureDir(p) {
  fs.mkdirSync(p, { recursive: true });
  return p;
}

module.exports = { serve, requirePlaywright, findBinary, runFfmpeg, probeDuration, ensureDir };
