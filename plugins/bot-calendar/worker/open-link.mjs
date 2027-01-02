// Opens an `orca://` link with the system, which hands it to Orca. The link is always one built here
// from a checked bot id.
import { execFile } from 'node:child_process'

const OPENERS = {
  darwin: ['open', []],
  // No shell, so nothing in the link can be read as a command.
  win32: ['rundll32.exe', ['url.dll,FileProtocolHandler']]
}

export function openLink(link, { run = execFile, platform = process.platform } = {}) {
  const [file, args] = OPENERS[platform] ?? ['xdg-open', []]
  return new Promise((resolve, reject) => {
    run(file, [...args, link], { timeout: 10_000, windowsHide: true }, (error) => (error ? reject(error) : resolve()))
  })
}
