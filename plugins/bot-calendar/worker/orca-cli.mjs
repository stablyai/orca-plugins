// Runs the `orca` command of the Orca this worker belongs to. The plugin API lists automations but
// leaves out their bot, one-time runs and run history, which the command has.
import { execFile } from 'node:child_process'

const TIMEOUT_MS = 30_000
// A page of 100 runs is about 350 KB, and a few hundred automations about 1 MB.
const MAX_OUTPUT = 128 * 1024 * 1024

/** A Windows launcher is a .cmd, which Node only starts through a shell. Every argument is ours. */
function launch(args, env, platform) {
  const command = env.ORCA_CLI_COMMAND || 'orca'
  const viaShell = platform === 'win32' && !/\.exe$/i.test(command)
  return { file: viaShell ? `"${command}"` : command, args, shell: viaShell }
}

export function createOrcaCli({ run = execFile, env = process.env, platform = process.platform } = {}) {
  return function orcaJson(args, { signal } = {}) {
    const { file, args: argv, shell } = launch([...args, '--json'], env, platform)
    return new Promise((resolve, reject) => {
      const options = { shell, signal, timeout: TIMEOUT_MS, maxBuffer: MAX_OUTPUT, windowsHide: true }
      run(file, argv, options, (error, stdout) => {
        try {
          const answer = JSON.parse(stdout)
          if (!error && answer.ok !== false) return resolve(answer.result ?? answer)
          const message = answer.error?.message ?? error?.message ?? 'Orca did not answer'
          reject(new Error(String(message).slice(0, 300)))
        } catch {
          reject(error ?? new Error('Orca sent an answer this plugin could not read'))
        }
      })
    })
  }
}
