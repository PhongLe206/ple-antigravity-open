'use strict';
const {
  readStdinJson,
  writeOut,
  getWorkspaceRoot,
  getStateFile,
  readJsonSafe,
  writeJsonAtomic
} = require('./common.cjs');

function handle(input) {
  if (!input || typeof input !== 'object') return {};
  const root = getWorkspaceRoot(input);
  const convId = input.conversationId || 'default';
  const stateFile = getStateFile(root, input);
  const state = readJsonSafe(stateFile, {});
  const convState = state[convId];

  if (!convState?.planTouched || convState.planReminderSent || !convState.lastPlanPath) {
    return {};
  }

  convState.planReminderSent = true;
  convState.planTouched = false;
  state[convId] = convState;
  try {
    writeJsonAtomic(stateFile, state);
  } catch {
    // Fail-open
  }

  return {
    injectSteps: [
      {
        systemMessage: {
          systemMessage: `[AGK Post-Plan Handoff] Plan updated at ${convState.lastPlanPath}. Validate with 'agk plan status "${convState.lastPlanPath}"' and confirm next step (/agk-plan validate, /agk-plan red-team, or /agk-cook) before implementation.`
        }
      }
    ]
  };
}

module.exports = handle;
if (require.main === module) {
  writeOut(handle(readStdinJson()));
}
