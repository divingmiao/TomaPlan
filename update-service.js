// 版本检测：只在主进程联网，渲染层通过 IPC 拿已经清洗过的结果。
// 数据源是 GitHub Releases（公开仓库，无需 token）。
// 这里只做三件事：拿最新 release、按语义版本比较、给出「是否该提示更新」。
'use strict';

const REPO = 'divingmiao/TomaPlan';
const API_URL = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const RELEASE_PAGE = 'https://github.com/' + REPO + '/releases/latest';
const REQUEST_TIMEOUT_MS = 12000;
// 一次会话内不重复联网：设置页手动点一次、启动自动一次，命中缓存就秒回。
const CACHE_TTL_MS = 15 * 60 * 1000;

let cache = { at: 0, data: null };

// 延迟 require：QA 里用纯净 node 跑比较逻辑时不会因为拿不到 electron 就崩掉。
function netOf() {
  return require('electron').net;
}

// 版本串有两种写法：应用版本 2.5.59；发布 tag v2.5.59-164.5（包号带在连字符后）。
const VER_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:[-.](\d+(?:\.\d+)?))?/i;

function parseVersion(text) {
  const raw = String(text == null ? '' : text).trim();
  const m = raw.match(VER_RE);
  if (!m) return null;
  return {
    major: Number(m[1]),
    minor: Number(m[2]),
    patch: Number(m[3]),
    build: m[4] == null ? null : String(m[4]),
    raw,
  };
}

// 返回 1 / 0 / -1。先比 2.5.x，只有前三段完全一样时才比包号；
// 包号只在一侧有时：当前版本没带包号说明是本机开发态，直接当同级，避免把「自己这一版」报成新版本。
function compareBuild(a, b) {
  const pa = String(a).split('.').map(Number);
  const pb = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] == null ? 0 : pa[i];
    const y = pb[i] == null ? 0 : pb[i];
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function compareVersions(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1;
  }
  const ab = a.build;
  const bb = b.build;
  if (ab == null && bb == null) return 0;
  // 两侧包号信息不全（开发态、或某个 Release 没写包号）时一律视为同级：
  // 宁可少提示一次，也不要把「自己这一版」报成有新版本。
  if (ab == null || bb == null) return 0;
  return compareBuild(ab, bb);
}

function tagOf(release) {
  return String((release && release.tag_name) || '');
}

// tag → 展示用版本：v2.5.60-164.6 → 2.5.60（包号单独给，前端拼「2.5.60 · 164.6」）
function versionOfTag(tag) {
  const v = parseVersion(tag);
  if (!v) return '';
  const base = v.major + '.' + v.minor + '.' + v.patch;
  return v.build == null ? base : base + '-' + v.build;
}

function pickAsset(release) {
  const assets = Array.isArray(release && release.assets) ? release.assets : [];
  // 优先 Windows 的 zip 包，其次任意 zip，再次就用发布页
  const zips = assets.filter((a) => a && typeof a.browser_download_url === 'string');
  const win = zips.find((a) => /win/i.test(a.name || '') && /\.zip$/i.test(a.name || ''));
  const anyZip = zips.find((a) => /\.zip$/i.test(a.name || ''));
  const hit = win || anyZip || null;
  if (!hit) return { downloadUrl: '', assetName: '', sizeBytes: 0 };
  return {
    downloadUrl: hit.browser_download_url,
    assetName: String(hit.name || ''),
    sizeBytes: Number(hit.size) || 0,
  };
}

function normalize(release, currentVersion) {
  const tag = tagOf(release);
  const latest = parseVersion(tag);
  const current = parseVersion(currentVersion);
  const asset = pickAsset(release);
  const latestVersion = versionOfTag(tag);
  let hasUpdate = false;
  if (latest && current) hasUpdate = compareVersions(latest, current) > 0;

  const notes = String((release && release.body) || '').replace(/\r\n/g, '\n').trim();

  return {
    ok: true,
    current: String(currentVersion || ''),
    latest: {
      version: latestVersion,
      tag,
      name: String((release && release.name) || ''),
      publishedAt: String((release && release.published_at) || ''),
      pageUrl: String((release && release.html_url) || RELEASE_PAGE),
      downloadUrl: asset.downloadUrl,
      assetName: asset.assetName,
      sizeBytes: asset.sizeBytes,
      notes: notes.length > 400 ? notes.slice(0, 400) + '…' : notes,
    },
    hasUpdate,
  };
}

async function fetchLatest() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await netOf().fetch(API_URL, {
      signal: controller.signal,
      headers: {
        // GitHub API 必须有 UA；带上应用名方便对方识别来源
        'User-Agent': 'TomaPlan-Updater',
        'Accept': 'application/vnd.github+json',
      },
    });
    if (!res.ok) {
      const err = new Error('GitHub 返回 HTTP ' + res.status);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function fail(error, currentVersion, cached) {
  const status = (error && error.status) || 0;
  // 给渲染层一个能翻译的短代号，原始的英文报错只放在 error 里做诊断
  const reason = (error && error.code === 'parse') ? 'parse'
    : (status === 403 || status === 429) ? 'rate'
      : (status ? 'http' : 'net');
  return {
    ok: false,
    current: String(currentVersion || ''),
    reason,
    error: String((error && error.message) || error || 'unknown'),
    status,
    // 失败时把上次成功的结果带回去，界面还能显示「上次检测」
    cached: cached || null,
  };
}

/**
 * 检测是否有新版本。
 * force=false 时命中 15 分钟缓存直接返回，避免设置页反复点、启动又打一次。
 */
async function checkUpdate({ force = false, currentVersion = '' } = {}) {
  const now = Date.now();
  if (!force && cache.data && now - cache.at < CACHE_TTL_MS) {
    return Object.assign({}, cache.data, { cached: true, checkedAt: cache.at });
  }
  try {
    const release = await fetchLatest();
    // tag 不按 x.y.z 起头就没法比较，宁可报「看不懂」也不假装是最新
    if (!parseVersion(tagOf(release))) {
      const err = new Error('无法识别最新版本号：' + (tagOf(release) || '(空)'));
      err.code = 'parse';
      throw err;
    }
    const data = normalize(release, currentVersion);
    cache = { at: Date.now(), data };
    return Object.assign({}, data, { cached: false, checkedAt: cache.at });
  } catch (error) {
    return fail(error, currentVersion, cache.data || null);
  }
}

function clearCache() {
  cache = { at: 0, data: null };
}

module.exports = {
  checkUpdate,
  clearCache,
  parseVersion,
  compareVersions,
  versionOfTag,
  normalize,
  API_URL,
  RELEASE_PAGE,
};
