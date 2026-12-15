module.exports = require('./hooks/privacy-guard.cjs');
if (require.main === module) {
  const { readStdinJson, writeOut } = require('./hooks/common.cjs');
  try {
    writeOut(module.exports(readStdinJson()));
  } catch {
    writeOut({ decision: 'deny', reason: 'Invalid policy input' });
  }
}
