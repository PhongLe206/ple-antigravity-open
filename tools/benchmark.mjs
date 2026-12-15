import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  ANTIGRAVITY_LIMITS,
  buildSkillIndex,
  evaluateContextBudget
} from '../core/optimizer.mjs'

const rootDir = path.resolve(import.meta.dirname, '..')
const defaultTasksPath = path.join(rootDir, 'tests', 'benchmark-tasks.json')
const reportsDir = path.join(rootDir, 'plans', 'production-completion', 'reports')

function median(values) {
  if (!values.length) return 0
  const sorted = values.slice().sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0
    ? Number(((sorted[mid - 1] + sorted[mid]) / 2).toFixed(2))
    : sorted[mid]
}

export function runBenchmark({ rounds = 3, tasksPath = defaultTasksPath, writeReport = true } = {}) {
  const tasks = JSON.parse(fs.readFileSync(tasksPath, 'utf8'))
  if (tasks.length < 30) throw new Error(`Expected >= 30 benchmark tasks, got ${tasks.length}`)

  const tmpWs = fs.mkdtempSync(path.join(os.tmpdir(), 'agk-bench-'))
  try {
    const roundMetrics = []
    let coldLatencyMs = 0
    let warmLatencyMs = 0

    for (let r = 0; r < rounds; r++) {
      const idxCold = buildSkillIndex({ workspace: tmpWs, useCache: false })
      coldLatencyMs = idxCold.loadLatencyMs
      const idxWarm = buildSkillIndex({ workspace: tmpWs, useCache: true })
      warmLatencyMs = idxWarm.loadLatencyMs

      const t0 = performance.now()
      const taskResults = tasks.map((task) => {
        const coreEval = evaluateContextBudget({
          index: idxWarm,
          profile: 'core',
          prompt: task.prompt,
          expectedSkillId: task.expectedCoreSkill,
          maxSkills: 1
        })
        const fullEval = evaluateContextBudget({
          index: idxWarm,
          profile: 'full',
          prompt: task.prompt,
          expectedSkillId: task.expectedFullSkill,
          maxSkills: 2
        })
        return {
          id: task.id,
          domain: task.domain,
          baseline: coreEval.baseline,
          core: {
            bytes: coreEval.optimized.bytes,
            chars: coreEval.optimized.chars,
            estimatedTokens: coreEval.optimized.estimatedTokens,
            stubEstimatedTokens: coreEval.optimized.stubEstimatedTokens,
            reductionPct: coreEval.reductionPct,
            hit: coreEval.routedHit,
            routedIds: coreEval.routedIds,
            withinBudget: coreEval.withinCustomizationBudget && coreEval.withinRulesBudget,
            safetyRulesPreserved: coreEval.safetyRulesPreserved
          },
          full: {
            bytes: fullEval.optimized.bytes,
            chars: fullEval.optimized.chars,
            estimatedTokens: fullEval.optimized.estimatedTokens,
            stubEstimatedTokens: fullEval.optimized.stubEstimatedTokens,
            reductionPct: fullEval.reductionPct,
            hit: fullEval.routedHit,
            routedIds: fullEval.routedIds,
            withinBudget: fullEval.withinCustomizationBudget && fullEval.withinRulesBudget,
            safetyRulesPreserved: fullEval.safetyRulesPreserved
          }
        }
      })
      const roundLatencyMs = Number((performance.now() - t0).toFixed(3))

      roundMetrics.push({
        round: r + 1,
        coldIndexMs: coldLatencyMs,
        warmIndexMs: warmLatencyMs,
        routingBatchMs: roundLatencyMs,
        perTaskLatencyMs: Number((roundLatencyMs / tasks.length).toFixed(3)),
        taskResults
      })
    }

    const latestTasks = roundMetrics[roundMetrics.length - 1].taskResults
    const coreReductions = latestTasks.map((t) => t.core.reductionPct)
    const fullReductions = latestTasks.map((t) => t.full.reductionPct)
    const coreHits = latestTasks.filter((t) => t.core.hit).length
    const fullHits = latestTasks.filter((t) => t.full.hit).length

    const summary = {
      generatedAt: new Date().toISOString(),
      host: { platform: process.platform, arch: process.arch, node: process.version },
      rounds,
      taskCount: tasks.length,
      domains: [...new Set(tasks.map((t) => t.domain))],
      methodology: {
        tokenEstimationFormula: ANTIGRAVITY_LIMITS.tokenEstimationMethod,
        errorMargin: ANTIGRAVITY_LIMITS.tokenEstimationErrorMargin,
        note: 'Baseline loads all 88 full SKILL.md + 6 rules + 13 agents. Core and Full profiles load concise metadata stubs plus routed task skills with always-on safety rules.'
      },
      actualMetrics: {
        baselineInitialBytes: latestTasks[0].baseline.bytes,
        baselineInitialChars: latestTasks[0].baseline.chars,
        coreMedianInitialBytes: median(latestTasks.map((t) => t.core.bytes)),
        fullMedianInitialBytes: median(latestTasks.map((t) => t.full.bytes)),
        medianColdIndexMs: median(roundMetrics.map((r) => r.coldIndexMs)),
        medianWarmIndexMs: median(roundMetrics.map((r) => r.warmIndexMs)),
        medianPerTaskLatencyMs: median(roundMetrics.map((r) => r.perTaskLatencyMs)),
        coreRoutingSuccessRatePct: Number(((coreHits / tasks.length) * 100).toFixed(2)),
        fullRoutingSuccessRatePct: Number(((fullHits / tasks.length) * 100).toFixed(2)),
        allSafetyRulesPreserved: latestTasks.every((t) => t.core.safetyRulesPreserved && t.full.safetyRulesPreserved),
        allWithinAntigravityBudget: latestTasks.every((t) => t.core.withinBudget && t.full.withinBudget)
      },
      estimatedMetrics: {
        baselineEstimatedTokens: latestTasks[0].baseline.estimatedTokens,
        coreMedianEstimatedTokens: median(latestTasks.map((t) => t.core.estimatedTokens)),
        fullMedianEstimatedTokens: median(latestTasks.map((t) => t.full.estimatedTokens)),
        coreMedianReductionPct: median(coreReductions),
        fullMedianReductionPct: median(fullReductions),
        targetReductionPct: 25,
        meetsCoreReductionTarget: median(coreReductions) >= 25
      },
      unavailableMetrics: {
        liveInputTokens: 'N/A',
        liveOutputTokens: 'N/A',
        cachedTokens: 'N/A',
        reason: 'Offline deterministic harness without paid API/host LLM calls'
      },
      tasks: latestTasks
    }

    if (writeReport) {
      fs.mkdirSync(reportsDir, { recursive: true })
      fs.writeFileSync(path.join(reportsDir, 'phase-11-benchmark.json'), JSON.stringify(summary, null, 2), 'utf8')
      const md = [
        '# Phase 11 — Token Optimization & 30-Task Context Benchmark',
        '',
        `- **Timestamp:** ${summary.generatedAt}`,
        `- **Host:** ${summary.host.platform}/${summary.host.arch}, Node ${summary.host.node}`,
        `- **Tasks evaluated:** ${summary.taskCount} tasks (${summary.domains.length} domains) x ${rounds} rounds`,
        `- **Token estimation method:** \`${summary.methodology.tokenEstimationFormula}\` (${summary.methodology.errorMargin})`,
        '',
        '## 1. Actual vs Estimated vs Unavailable Metrics',
        '',
        '| Category | Metric | Value |',
        '|---|---|---|',
        `| Actual | Baseline initial context (bytes) | ${summary.actualMetrics.baselineInitialBytes} |`,
        `| Actual | Core median initial context (bytes) | ${summary.actualMetrics.coreMedianInitialBytes} |`,
        `| Actual | Full progressive median context (bytes) | ${summary.actualMetrics.fullMedianInitialBytes} |`,
        `| Actual | Cold skill-index build time (median ms) | ${summary.actualMetrics.medianColdIndexMs} |`,
        `| Actual | Warm cached index load time (median ms) | ${summary.actualMetrics.medianWarmIndexMs} |`,
        `| Actual | Per-task routing latency (median ms) | ${summary.actualMetrics.medianPerTaskLatencyMs} |`,
        `| Actual | Core routing accuracy (${tasks.length} tasks) | ${summary.actualMetrics.coreRoutingSuccessRatePct}% |`,
        `| Actual | Full routing accuracy (${tasks.length} tasks) | ${summary.actualMetrics.fullRoutingSuccessRatePct}% |`,
        `| Actual | Safety rules preserved | ${summary.actualMetrics.allSafetyRulesPreserved} |`,
        `| Estimated (±15%) | Baseline initial tokens | ~${summary.estimatedMetrics.baselineEstimatedTokens} |`,
        `| Estimated (±15%) | Core median initial tokens | ~${summary.estimatedMetrics.coreMedianEstimatedTokens} |`,
        `| Estimated (±15%) | Full progressive median tokens | ~${summary.estimatedMetrics.fullMedianEstimatedTokens} |`,
        `| Estimated (±15%) | **Core median reduction vs Baseline** | **${summary.estimatedMetrics.coreMedianReductionPct}%** (target >= 25%: ${summary.estimatedMetrics.meetsCoreReductionTarget ? 'PASS' : 'FAIL'}) |`,
        `| Estimated (±15%) | Full progressive median reduction | ${summary.estimatedMetrics.fullMedianReductionPct}% |`,
        `| Unavailable | Live API input/output/cached tokens | ${summary.unavailableMetrics.liveInputTokens} (${summary.unavailableMetrics.reason}) |`,
        '',
        '## 2. Per-Task Summary (Round 3)',
        '',
        '| ID | Domain | Core Routed | Core Red. % | Full Routed | Full Red. % | Core Hit | Full Hit |',
        '|---|---|---|---|---|---|---|---|',
        ...summary.tasks.map((t) =>
          `| ${t.id} | ${t.domain} | ${t.core.routedIds.join(', ')} | ${t.core.reductionPct}% | ${t.full.routedIds.join(', ')} | ${t.full.reductionPct}% | ${t.core.hit ? 'PASS' : 'MISS'} | ${t.full.hit ? 'PASS' : 'MISS'} |`
        ),
        ''
      ].join('\n')
      fs.writeFileSync(path.join(reportsDir, 'phase-11-benchmark.md'), md, 'utf8')
    }

    return summary
  } finally {
    fs.rmSync(tmpWs, { recursive: true, force: true })
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const res = runBenchmark({ rounds: 3, writeReport: true })
  console.log(JSON.stringify({
    ok: res.estimatedMetrics.meetsCoreReductionTarget && res.actualMetrics.allSafetyRulesPreserved,
    taskCount: res.taskCount,
    actual: res.actualMetrics,
    estimated: res.estimatedMetrics,
    unavailable: res.unavailableMetrics
  }, null, 2))
  if (!res.estimatedMetrics.meetsCoreReductionTarget) process.exitCode = 1
}
