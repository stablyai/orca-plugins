// Bot pictures. Orca keeps each bot in a folder with a bot.json and, for an uploaded picture, an
// avatar.png. This reads those two files and nothing else in the folder.
import { open, readdir, readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import path from 'node:path'
import { projectPicture } from './project.mjs'

const STANDARD_PROFILES = new Set(['orca', 'orca-dev', '.orca'])
// Base64 grows by a third, and a worker's answer may be at most 1 MiB.
export const PICTURE_CHUNK = 720 * 1024

/** Standard profiles share `~/.orca/bots`; any other profile keeps its own. */
export function botsRoot({ env = process.env, home = homedir() } = {}) {
  const profile = env.ORCA_USER_DATA_PATH
  const standard = !profile || STANDARD_PROFILES.has(path.basename(profile).toLowerCase())
  return path.join(standard ? path.join(home, '.orca') : profile, 'bots')
}

export function createBotFolders(root = botsRoot()) {
  /** Bot id to its folder, from the last read. The page names a bot, never a path. */
  let folders = new Map()

  return {
    /** Bot id to its picture. A bot without a readable folder is left out. */
    async pictures() {
      const entries = await readdir(root, { withFileTypes: true }).catch(() => [])
      const found = await Promise.all(
        entries.map(async (entry) => {
          if (entry.name.startsWith('.') || entry.isFile()) return null
          const folder = path.join(root, entry.name)
          try {
            return { folder, file: JSON.parse(await readFile(path.join(folder, 'bot.json'), 'utf8')) }
          } catch {
            return null
          }
        })
      )
      const known = found.filter((item) => typeof item?.file?.id === 'string')
      folders = new Map(known.map(({ folder, file }) => [file.id, folder]))
      return new Map(known.map(({ file }) => [file.id, projectPicture(file)]))
    },

    /** One piece of an uploaded picture, and the file's whole size. */
    async picture(botId, offset) {
      if (!folders.has(botId)) await this.pictures()
      const folder = folders.get(botId)
      if (!folder) return null
      const file = await open(path.join(folder, 'avatar.png'), 'r').catch(() => null)
      if (!file) return null
      try {
        const { size } = await file.stat()
        const length = Math.max(0, Math.min(PICTURE_CHUNK, size - offset))
        const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, offset)
        return { size, data: buffer.toString('base64', 0, bytesRead) }
      } finally {
        await file.close()
      }
    }
  }
}
