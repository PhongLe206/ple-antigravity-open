import fs from 'node:fs'
import path from 'node:path'
import { parse } from 'yaml'
import { target } from '../core/paths.mjs'
import { config, redactConfigValue } from '../core/config.mjs'
import { buildRegistry } from '../core/registry.mjs'
import { inspectHooksManifest, lifecycle } from '../core/lifecycle.mjs'
import { readEvents, exportSafeMetrics } from '../core/events.mjs'
import { ANTIGRAVITY_LIMITS, buildSkillIndex, evaluateContextBudget, summarizeLogs } from '../core/optimizer.mjs'
import { planStatus } from '../core/plans.mjs'
import manifest from '../manifest.json' with { type: 'json' }
import runtimeLock from '../runtime-lock.json' with { type: 'json' }

const kitRoot = path.resolve(import.meta.dirname, '..')
const catalogDir = path.join(kitRoot, 'catalog')

const TABS = [
  { id: 'overview', label: 'Overview' },
  { id: 'skills', label: 'Skills' },
  { id: 'agents', label: 'Agents' },
  { id: 'hooks', label: 'Hooks' },
  { id: 'runtime', label: 'Runtime' },
  { id: 'token-usage', label: 'Token Usage' },
  { id: 'performance', label: 'Performance' },
  { id: 'test-results', label: 'Test Results' },
  { id: 'logs', label: 'Logs' },
  { id: 'configuration', label: 'Configuration' },
  { id: 'updates', label: 'Updates' },
  { id: 'diagnostics', label: 'Diagnostics' }
]

function safeReadJson(p, fallback = null) {
  if (!fs.existsSync(p)) return fallback
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'))
  } catch {
    return fallback
  }
}

function escapeHtml(s) {
  return String(s ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function safeJsonEmbed(obj) {
  return JSON.stringify(obj)
    .replaceAll('<', '\\u003c')
    .replaceAll('>', '\\u003e')
    .replaceAll('&', '\\u0026')
}

function loadAgentsMetadata() {
  const dir = path.join(catalogDir, 'agents')
  if (!fs.existsSync(dir)) return []
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort()
    .map((f) => {
      const slug = path.basename(f, '.md')
      const raw = fs.readFileSync(path.join(dir, f), 'utf8')
      const fm = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
      let attrs = {}
      try { attrs = fm ? (parse(fm[1]) || {}) : {} } catch {}
      return {
        id: slug,
        model: attrs.model || 'inherit',
        subagent: Boolean(attrs.subagent),
        description: String(attrs.description || '').slice(0, 220),
        bytes: Buffer.byteLength(raw, 'utf8')
      }
    })
}

export function collectDashboardSnapshot(workspace = process.cwd()) {
  const dir = path.resolve(workspace)
  let cfgLoaded = { value: { platform: 'local', profile: 'core', scope: 'workspace', privacyBlock: true, paths: { docs: 'docs', plans: 'plans' } }, sources: {} }
  let configError = null
  try {
    cfgLoaded = config(dir)
  } catch (e) {
    configError = e.message
  }

  let statusData = { ok: false, installed: false, conflict: false, locked: false, incompleteJournal: null, backupsCount: 0 }
  try {
    statusData = lifecycle('status', dir)
  } catch (e) {
    configError = configError || e.message
  }

  const registry = buildRegistry(dir, { profile: cfgLoaded.value.profile || 'core' })
  const agents = loadAgentsMetadata()
  const hooks = inspectHooksManifest(catalogDir)
  const safeMetrics = exportSafeMetrics(dir)
  const rawEvents = readEvents(dir)

  let skillIndex
  let budgetCore
  let budgetFull
  try {
    skillIndex = buildSkillIndex({ catalogDir, workspace: dir, useCache: true })
    budgetCore = evaluateContextBudget({ index: skillIndex, profile: 'core', prompt: 'implement architecture feature' })
    budgetFull = evaluateContextBudget({ index: skillIndex, profile: 'full', prompt: 'implement architecture feature' })
  } catch {
    skillIndex = { skills: [], rules: [], agents: [], loadLatencyMs: null }
    budgetCore = null
    budgetFull = null
  }

  let plans = { ok: true, plans: [] }
  try {
    plans = planStatus({ workspace: dir })
  } catch {}

  const benchmarkReport = safeReadJson(path.join(kitRoot, 'plans', 'production-completion', 'reports', 'phase-11-benchmark.json'), null)
    || safeReadJson(target(dir, '.agk/state/benchmark.json'), null)

  const installedMeta = safeReadJson(target(dir, '.agk/installed.json'), null)
  const journalMeta = safeReadJson(target(dir, '.agk/journal.json'), null)
  const backupsDir = target(dir, '.agk/backups')
  const backups = fs.existsSync(backupsDir)
    ? fs.readdirSync(backupsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => ({
        id: d.name,
        mtime: fs.statSync(path.join(backupsDir, d.name)).mtime.toISOString()
      }))
    : []

  const rawEventLines = rawEvents.map((e) => `${e.at} [${e.command}] ok=${e.ok} ${e.ms}ms`)

  return {
    product: manifest.displayName,
    version: manifest.version,
    generatedAt: new Date().toISOString(),
    workspace: path.basename(dir),
    tabs: TABS,
    overview: {
      totalRuns: rawEvents.length,
      installed: statusData.installed,
      version: statusData.version || null,
      profile: statusData.profile,
      platform: statusData.platform,
      totalSkills: registry.total,
      healthySkills: registry.healthy,
      quarantinedSkills: registry.quarantined,
      erroredSkills: registry.errored,
      agentsCount: agents.length,
      hooksCount: hooks.hooks.length,
      liveApiTokens: 'N/A',
      coreReductionPct: benchmarkReport?.estimatedMetrics?.coreMedianReductionPct ?? budgetCore?.reductionPct ?? null
    },
    skills: registry.skills,
    agents,
    hooks,
    runtime: {
      node: process.version,
      lockedNode: runtimeLock.node,
      os: process.platform,
      arch: process.arch,
      platform: statusData.platform,
      scope: statusData.scope,
      nativeWorkspaceSynced: Boolean(statusData.nativeWorkspaceSynced)
    },
    tokenUsage: {
      methodology: ANTIGRAVITY_LIMITS,
      actual: {
        baselineInitialBytes: benchmarkReport?.actualMetrics?.baselineInitialBytes ?? budgetCore?.baseline?.bytes ?? null,
        coreMedianInitialBytes: benchmarkReport?.actualMetrics?.coreMedianInitialBytes ?? budgetCore?.optimized?.bytes ?? null,
        fullMedianInitialBytes: benchmarkReport?.actualMetrics?.fullMedianInitialBytes ?? budgetFull?.optimized?.bytes ?? null,
        indexLatencyMs: skillIndex.loadLatencyMs ?? null
      },
      estimated: {
        baselineEstimatedTokens: benchmarkReport?.estimatedMetrics?.baselineEstimatedTokens ?? budgetCore?.baseline?.estimatedTokens ?? null,
        coreEstimatedTokens: benchmarkReport?.estimatedMetrics?.coreMedianEstimatedTokens ?? budgetCore?.optimized?.estimatedTokens ?? null,
        fullEstimatedTokens: benchmarkReport?.estimatedMetrics?.fullMedianEstimatedTokens ?? budgetFull?.optimized?.estimatedTokens ?? null,
        coreReductionPct: benchmarkReport?.estimatedMetrics?.coreMedianReductionPct ?? budgetCore?.reductionPct ?? null
      },
      unavailable: {
        liveInputTokens: 'N/A',
        liveOutputTokens: 'N/A',
        cachedTokens: 'N/A',
        reason: 'Bản local/offline không thu phí hoặc gọi API mô hình trực tiếp'
      }
    },
    performance: {
      commands: safeMetrics.commands,
      totalEvents: safeMetrics.totalEvents
    },
    testResults: {
      benchmark: benchmarkReport ? {
        generatedAt: benchmarkReport.generatedAt,
        taskCount: benchmarkReport.taskCount,
        coreRoutingRatePct: benchmarkReport.actualMetrics?.coreRoutingSuccessRatePct,
        fullRoutingRatePct: benchmarkReport.actualMetrics?.fullRoutingSuccessRatePct,
        meetsCoreReductionTarget: benchmarkReport.estimatedMetrics?.meetsCoreReductionTarget,
        tasks: (benchmarkReport.tasks || []).slice(0, 30)
      } : null,
      plans: plans.plans || []
    },
    logs: {
      summary: summarizeLogs(rawEventLines, 50),
      events: rawEvents.slice(-200)
    },
    configuration: {
      value: redactConfigValue(cfgLoaded.value),
      sources: cfgLoaded.sources,
      error: configError
    },
    updates: {
      installedMeta: installedMeta ? {
        version: installedMeta.version,
        profile: installedMeta.profile,
        platform: installedMeta.platform,
        scope: installedMeta.scope,
        transaction: installedMeta.transaction,
        installedAt: installedMeta.installedAt
      } : null,
      journal: journalMeta,
      backups
    },
    diagnostics: {
      ok: statusData.ok && !configError,
      conflict: Boolean(statusData.conflict),
      locked: Boolean(statusData.locked),
      incompleteJournal: statusData.incompleteJournal,
      privacyBlockEnforced: cfgLoaded.value.privacyBlock === true,
      configError
    }
  }
}

export function generateDashboard(workspace = process.cwd()) {
  const snap = collectDashboardSnapshot(workspace)
  const navButtons = TABS.map((t, i) =>
    `<button type="button" class="tab-btn${i === 0 ? ' active' : ''}" data-tab="${escapeHtml(t.id)}">${escapeHtml(t.label)}</button>`
  ).join('')

  const baseTokens = snap.tokenUsage.estimated.baselineEstimatedTokens || 1
  const coreTokens = snap.tokenUsage.estimated.coreEstimatedTokens || 0
  const fullTokens = snap.tokenUsage.estimated.fullEstimatedTokens || 0
  const coreW = Math.max(4, Math.round((coreTokens / baseTokens) * 320))
  const fullW = Math.max(4, Math.round((fullTokens / baseTokens) * 320))

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:;">
<title>${escapeHtml(snap.product)} ${escapeHtml(snap.version)} — Dashboard</title>
<style>
:root{--bg:#0b1524;--panel:#122238;--panel2:#172b47;--text:#e6effa;--muted:#9fb3cc;--accent:#4de0c9;--border:#263f5e;--ok:#22c55e;--warn:#f59e0b;--err:#ef4444}
body.light{--bg:#f4f7fb;--panel:#ffffff;--panel2:#eef3f9;--text:#0f172a;--muted:#475569;--accent:#0f766e;--border:#cbd5e1}
*{box-sizing:border-box}
body{margin:0;font:14px/1.5 system-ui,-apple-system,sans-serif;background:var(--bg);color:var(--text)}
header{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;padding:16px 24px;border-bottom:1px solid var(--border);background:var(--panel)}
h1{display:flex;align-items:center;gap:10px;margin:0;font-size:18px;color:var(--accent)}
.meta{font-size:12px;color:var(--muted)}
.controls{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
button,input,select{font:inherit;padding:6px 10px;border-radius:6px;border:1px solid var(--border);background:var(--panel2);color:var(--text)}
button{cursor:pointer}
.tab-btn.active{background:var(--accent);color:#06201c;border-color:var(--accent);font-weight:600}
nav{display:flex;flex-wrap:wrap;gap:6px;padding:12px 24px;border-bottom:1px solid var(--border);background:var(--panel)}
main{max-width:1280px;margin:0 auto;padding:20px 24px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px;margin-bottom:20px}
.card{background:var(--panel);border:1px solid var(--border);border-radius:10px;padding:14px}
.card small{display:block;color:var(--muted);margin-bottom:4px}
.card strong{font-size:20px}
.badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:600}
.b-ok{background:#166534;color:#dcfce7}.b-warn{background:#92400e;color:#fef3c7}.b-err{background:#991b1b;color:#fee2e2}.b-muted{background:var(--panel2);color:var(--muted)}
.panel{display:none}.panel.active{display:block}
table{width:100%;border-collapse:collapse;background:var(--panel);border:1px solid var(--border);border-radius:8px;overflow:hidden;margin-top:10px}
th,td{padding:8px 10px;text-align:left;border-bottom:1px solid var(--border);font-size:13px;vertical-align:top}
th{background:var(--panel2);cursor:pointer;user-select:none}
.toolbar{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;align-items:center}
.empty{padding:18px;text-align:center;color:var(--muted);background:var(--panel);border:1px dashed var(--border);border-radius:8px}
.hidden{display:none}
pre{background:var(--panel2);padding:12px;border-radius:8px;overflow:auto;font-size:12px}
@media(max-width:768px){header,nav,main{padding:12px}}
</style>
</head>
<body>
<header>
  <div>
    <h1><a href="https://github.com/PhongLe206/ple-antigravity-open" aria-label="GitHub · Ple Antigravity Open"><img width="42" style="display:block;border-radius:8px" alt="" src="data:image/png;base64,${fs.readFileSync(path.join(catalogDir, 'assets/logo.png')).toString('base64')}"></a>${escapeHtml(snap.product)} ${escapeHtml(snap.version)}</h1>
    <div class="meta">Workspace: <strong>${escapeHtml(snap.workspace)}</strong> · Cập nhật lúc: <span id="last-updated">${escapeHtml(snap.generatedAt)}</span> · Báo cáo ngoại tuyến</div>
  </div>
  <div class="controls">
    <button type="button" id="theme-toggle">Đổi giao diện Sáng/Tối</button>
    <button type="button" id="export-json">Xuất JSON</button>
    <button type="button" id="export-csv">Xuất CSV</button>
  </div>
</header>
<nav id="tab-nav">${navButtons}</nav>
<main>
  <div id="loading-state" class="card hidden">Đang tải dữ liệu...</div>
  <div id="error-state" class="card b-err hidden"></div>

  <section class="panel active" data-panel="overview">
    <div class="kpis">
      <div class="card"><small>Số lượt chạy CLI (Actual)</small><strong>${snap.overview.totalRuns} lượt</strong></div>
      <div class="card"><small>Trạng thái cài đặt (Actual)</small><strong>${snap.overview.installed ? 'Đã cài (' + escapeHtml(snap.overview.profile) + ')' : 'Chưa cài'}</strong></div>
      <div class="card"><small>Skills hợp lệ (Actual)</small><strong>${snap.overview.healthySkills} / ${snap.overview.totalSkills}</strong></div>
      <div class="card"><small>Giảm context Core (Estimated ±15%)</small><strong>${snap.overview.coreReductionPct !== null ? escapeHtml(String(snap.overview.coreReductionPct)) + '%' : 'N/A'}</strong></div>
      <div class="card"><small>Live API Tokens (Unavailable)</small><strong>N/A</strong><span class="meta">Ngoại tuyến</span></div>
    </div>
    <div class="card">
      <h3>Biểu đồ so sánh kích thước ngữ cảnh ước tính (tokens ±15%)</h3>
      <svg width="100%" height="120" viewBox="0 0 560 120" role="img" aria-label="Token Budget Comparison">
        <text x="10" y="25" fill="currentColor" font-size="12">Baseline (88 full): ~${baseTokens}</text>
        <rect x="190" y="12" width="320" height="18" rx="4" fill="#ef4444"/>
        <text x="10" y="60" fill="currentColor" font-size="12">Full Progressive: ~${fullTokens}</text>
        <rect x="190" y="47" width="${fullW}" height="18" rx="4" fill="#f59e0b"/>
        <text x="10" y="95" fill="currentColor" font-size="12">Core Progressive: ~${coreTokens}</text>
        <rect x="190" y="82" width="${coreW}" height="18" rx="4" fill="#4de0c9"/>
      </svg>
    </div>
  </section>

  <section class="panel" data-panel="skills">
    <div class="toolbar">
      <input type="search" id="skill-search" placeholder="Tìm skill...">
      <select id="skill-health-filter"><option value="all">Tất cả trạng thái</option><option value="healthy">Healthy</option><option value="quarantined">Quarantined</option><option value="error">Error</option></select>
      <select id="skill-sort"><option value="id">Sắp xếp: ID</option><option value="tokenBudget">Token Budget</option><option value="category">Category</option></select>
      <button type="button" id="skill-prev">&lt;</button>
      <span id="skill-page-info" class="meta"></span>
      <button type="button" id="skill-next">&gt;</button>
    </div>
    <table><thead><tr><th>ID</th><th>Category</th><th>Enabled</th><th>Health</th><th>Budget (est)</th><th>License</th></tr></thead><tbody id="skills-tbody"></tbody></table>
    <div id="skills-empty" class="empty hidden">Không tìm thấy skill phù hợp bộ lọc.</div>
  </section>

  <section class="panel" data-panel="agents">
    <table><thead><tr><th>ID</th><th>Model</th><th>Subagent</th><th>Bytes</th><th>Description</th></tr></thead><tbody>
    ${snap.agents.map((a) => `<tr><td>${escapeHtml(a.id)}</td><td>${escapeHtml(a.model)}</td><td>${a.subagent ? 'true' : 'false'}</td><td>${a.bytes}</td><td>${escapeHtml(a.description)}</td></tr>`).join('')}
    </tbody></table>
  </section>

  <section class="panel" data-panel="hooks">
    <table><thead><tr><th>Group</th><th>Event</th><th>Matcher</th><th>Script</th><th>Status</th></tr></thead><tbody>
    ${snap.hooks.hooks.map((h) => `<tr><td>${escapeHtml(h.group)}</td><td>${escapeHtml(h.event)}</td><td><code>${escapeHtml(h.matcher)}</code></td><td>${escapeHtml(h.script || '-')}</td><td><span class="badge ${h.exists ? 'b-ok' : 'b-err'}">${h.exists ? 'OK' : 'Missing'}</span></td></tr>`).join('')}
    </tbody></table>
  </section>

  <section class="panel" data-panel="runtime">
    <div class="card"><pre>${escapeHtml(JSON.stringify(snap.runtime, null, 2))}</pre></div>
  </section>

  <section class="panel" data-panel="token-usage">
    <div class="kpis">
      <div class="card"><small><span class="badge b-ok">Actual</span> Baseline Initial Bytes</small><strong>${snap.tokenUsage.actual.baselineInitialBytes ?? 'N/A'}</strong></div>
      <div class="card"><small><span class="badge b-ok">Actual</span> Core Initial Bytes</small><strong>${snap.tokenUsage.actual.coreMedianInitialBytes ?? 'N/A'}</strong></div>
      <div class="card"><small><span class="badge b-warn">Estimated ±15%</span> Core Tokens (${escapeHtml(ANTIGRAVITY_LIMITS.tokenEstimationMethod)})</small><strong>~${coreTokens}</strong></div>
      <div class="card"><small><span class="badge b-muted">Unavailable</span> Live Model Tokens</small><strong>N/A</strong><span class="meta">${escapeHtml(snap.tokenUsage.unavailable.reason)}</span></div>
    </div>
  </section>

  <section class="panel" data-panel="performance">
    ${snap.performance.commands.length === 0
      ? '<div class="empty">Chưa có dữ liệu hiệu năng CLI (bật opt-in AGK_METRICS=1 để ghi nhận).</div>'
      : `<table><thead><tr><th>Command</th><th>Count</th><th>Failures</th><th>p50 ms</th><th>p95 ms</th></tr></thead><tbody>${snap.performance.commands.map((c) => `<tr><td>${escapeHtml(c.command)}</td><td>${c.count}</td><td>${c.failures}</td><td>${c.p50Ms ?? '—'}</td><td>${c.p95Ms ?? '—'}</td></tr>`).join('')}</tbody></table>`}
  </section>

  <section class="panel" data-panel="test-results">
    ${snap.testResults.benchmark
      ? `<div class="card"><h3>Benchmark 30 Tác vụ (Actual / Estimated)</h3><p>Tasks: ${snap.testResults.benchmark.taskCount} · Core Routing: ${snap.testResults.benchmark.coreRoutingRatePct}% · Full Routing: ${snap.testResults.benchmark.fullRoutingRatePct}% · Core Reduction Target (>=25%): ${snap.testResults.benchmark.meetsCoreReductionTarget ? 'PASS' : 'FAIL'}</p></div>`
      : '<div class="empty">Chưa có dữ liệu benchmark gần nhất.</div>'}
  </section>

  <section class="panel" data-panel="logs">
    <div class="toolbar"><input type="search" id="log-search" placeholder="Lọc log CLI..."></div>
    ${snap.logs.events.length === 0
      ? '<div class="empty">Chưa có sự kiện nào trong .agk/logs/events.jsonl.</div>'
      : '<table><thead><tr><th>Time</th><th>Command</th><th>OK</th><th>Duration (ms)</th></tr></thead><tbody id="logs-tbody"></tbody></table>'}
  </section>

  <section class="panel" data-panel="configuration">
    <div class="card"><h3>Cấu hình hợp nhất (đã ẩn thông tin nhạy cảm)</h3><pre>${escapeHtml(JSON.stringify(snap.configuration, null, 2))}</pre></div>
  </section>

  <section class="panel" data-panel="updates">
    <div class="card"><pre>${escapeHtml(JSON.stringify(snap.updates, null, 2))}</pre></div>
  </section>

  <section class="panel" data-panel="diagnostics">
    <div class="card"><pre>${escapeHtml(JSON.stringify(snap.diagnostics, null, 2))}</pre></div>
  </section>
</main>
<script id="agk-state" type="application/json">${safeJsonEmbed(snap)}</script>
<script id="agk-dashboard-script">
(function(){
  var raw = document.getElementById('agk-state');
  var data = raw ? JSON.parse(raw.textContent) : {};
  var tabBtns = document.querySelectorAll('.tab-btn');
  var panels = document.querySelectorAll('.panel');
  tabBtns.forEach(function(btn){
    btn.addEventListener('click', function(){
      tabBtns.forEach(function(b){ b.classList.remove('active'); });
      panels.forEach(function(p){ p.classList.remove('active'); });
      btn.classList.add('active');
      var targetPanel = document.querySelector('.panel[data-panel="' + btn.dataset.tab + '"]');
      if (targetPanel) targetPanel.classList.add('active');
    });
  });

  var themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) themeBtn.addEventListener('click', function(){ document.body.classList.toggle('light'); });

  function downloadFile(name, content, type){
    var blob = new Blob([content], { type: type });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }
  var ej = document.getElementById('export-json');
  if (ej) ej.addEventListener('click', function(){ downloadFile('agk-snapshot.json', JSON.stringify(data, null, 2), 'application/json'); });
  var ec = document.getElementById('export-csv');
  if (ec) ec.addEventListener('click', function(){
    var rows = [['id','category','enabled','health','tokenBudget']];
    (data.skills || []).forEach(function(s){ rows.push([s.id, s.category, s.enabled, s.health, s.tokenBudget]); });
    downloadFile('agk-skills.csv', rows.map(function(r){ return r.join(','); }).join('\\n'), 'text/csv');
  });

  var page = 1, pageSize = 20;
  var searchEl = document.getElementById('skill-search');
  var filterEl = document.getElementById('skill-health-filter');
  var sortEl = document.getElementById('skill-sort');
  var tbody = document.getElementById('skills-tbody');
  var emptyEl = document.getElementById('skills-empty');
  var pageInfo = document.getElementById('skill-page-info');
  function renderSkills(){
    if (!tbody) return;
    var q = (searchEl && searchEl.value || '').toLowerCase();
    var h = (filterEl && filterEl.value) || 'all';
    var sk = (sortEl && sortEl.value) || 'id';
    var filtered = (data.skills || []).filter(function(s){
      return (!q || s.id.toLowerCase().includes(q) || s.description.toLowerCase().includes(q)) && (h === 'all' || s.health === h);
    }).sort(function(a, b){
      if (sk === 'tokenBudget') return b.tokenBudget - a.tokenBudget;
      return String(a[sk]).localeCompare(String(b[sk]));
    });
    var totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    if (page > totalPages) page = totalPages;
    var slice = filtered.slice((page - 1) * pageSize, page * pageSize);
    tbody.innerHTML = '';
    slice.forEach(function(s){
      var tr = document.createElement('tr');
      [s.id, s.category, s.enabled ? 'Enabled' : 'Disabled', s.health, String(s.tokenBudget), s.license].forEach(function(val){
        var td = document.createElement('td');
        td.textContent = val;
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    if (emptyEl) emptyEl.classList.toggle('hidden', slice.length > 0);
    if (pageInfo) pageInfo.textContent = 'Trang ' + page + ' / ' + totalPages + ' (' + filtered.length + ' skills)';
  }
  if (searchEl) searchEl.addEventListener('input', function(){ page = 1; renderSkills(); });
  if (filterEl) filterEl.addEventListener('change', function(){ page = 1; renderSkills(); });
  if (sortEl) sortEl.addEventListener('change', renderSkills);
  var prevBtn = document.getElementById('skill-prev');
  var nextBtn = document.getElementById('skill-next');
  if (prevBtn) prevBtn.addEventListener('click', function(){ if (page > 1) { page--; renderSkills(); } });
  if (nextBtn) nextBtn.addEventListener('click', function(){ page++; renderSkills(); });
  renderSkills();

  var logsTbody = document.getElementById('logs-tbody');
  var logSearch = document.getElementById('log-search');
  function renderLogs(){
    if (!logsTbody) return;
    var q = (logSearch && logSearch.value || '').toLowerCase();
    logsTbody.innerHTML = '';
    (data.logs && data.logs.events || []).filter(function(e){
      return !q || e.command.toLowerCase().includes(q) || String(e.at).toLowerCase().includes(q);
    }).slice().reverse().forEach(function(e){
      var tr = document.createElement('tr');
      [e.at, e.command, String(e.ok), String(e.ms)].forEach(function(v){
        var td = document.createElement('td');
        td.textContent = v;
        tr.appendChild(td);
      });
      logsTbody.appendChild(tr);
    });
  }
  if (logSearch) logSearch.addEventListener('input', renderLogs);
  renderLogs();
})();
</script>
</body>
</html>`
}
