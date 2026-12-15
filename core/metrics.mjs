import {
  ALLOWED_COMMANDS,
  recordEvent,
  readEvents,
  exportSafeMetrics,
  clearMetrics
} from './events.mjs'
import { generateDashboard } from '../dashboard/generator.mjs'

export { ALLOWED_COMMANDS, readEvents, exportSafeMetrics, clearMetrics }

export function record(dir, command, ok, ms, meta = {}) {
  return recordEvent(dir, command, ok, ms, meta)
}

export function dashboard(dir) {
  return generateDashboard(dir)
}
