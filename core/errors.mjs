export class AgkError extends Error {
  constructor(message, exitCode = 2, code = 'AGK_ERROR', details = null) {
    super(message)
    this.name = 'AgkError'
    this.exitCode = exitCode
    this.code = code
    if (details) this.details = details
  }
}
