// The page in a browser, answered by the real worker code.
//   node scripts/preview.mjs            made-up bots
//   NOW=1799250000000 node scripts/preview.mjs    the same, at that moment
//   node scripts/preview.mjs --live     your Orca's bots and automations, read only
// Add ?dark or ?light for Orca's theme class. Pausing never reaches Orca from here.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import process from 'node:process'
import { createBotFolders } from '../worker/bot-folders.mjs'
import { createHandlers } from '../worker/main.mjs'
import { createOrcaCli } from '../worker/orca-cli.mjs'
import { calendarFor, occurrences, readRule } from '../panel/schedule.js'
import { sampleOrca } from './sample.mjs'

const PANEL = path.resolve(import.meta.dirname, '../panel')
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' }
// What Orca sends with a plugin's page, plus `connect-src` for the stand-in below.
const POLICY =
  "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; " +
  "img-src 'self' data: blob:; connect-src 'self' data: blob:; frame-src 'none'; object-src 'none'; base-uri 'none'"

const ahead = process.env.NOW ? Number(process.env.NOW) - Date.now() : 0
const live = process.argv.includes('--live')
const port = Number(process.env.PORT ?? 4173)
const sample = live ? null : sampleOrca({ now: Date.now() + ahead, readRule, calendarFor, occurrences })
const orcaJson = live ? createOrcaCli() : sample.orcaJson
const folders = live ? createBotFolders() : { pictures: async () => sample.pictures, picture: async () => null }
const host = {
  async call(method) {
    if (method === 'automation.update') return { updated: true }
    const { automations } = await orcaJson(['automations', 'list'])
    return { automations: automations.slice(0, 200), truncated: automations.length > 200 }
  }
}
const handlers = createHandlers({ host, orcaJson, folders, openLink: async (link) => console.log(link) })

const SHIM = `<script>{const real=Date.now;Date.now=()=>real()+${ahead}}window.orca={locale:'en-US',plugin:{async request(name,input,{signal}={}){
const answer=await fetch('/request/'+name,{method:'POST',body:JSON.stringify(input??{}),signal});
const {result,error}=await answer.json();if(error)throw Object.assign(new Error(error),{code:'action_failed'});return result}}}</script>`

createServer(async (request, response) => {
  const url = new URL(request.url, 'http://localhost')
  if (url.pathname.startsWith('/request/')) {
    let body = ''
    for await (const chunk of request) body += chunk
    const started = performance.now()
    const name = url.pathname.slice('/request/'.length)
    const answer = await Promise.resolve(handlers[name](JSON.parse(body), {})).then(
      (result) => ({ result }),
      (error) => ({ error: error.message })
    )
    const text = JSON.stringify(answer)
    console.log(`${name} ${Math.round(performance.now() - started)} ms, ${Math.round(text.length / 1024)} KB`)
    response.end(text)
    return
  }
  const theme = ['dark', 'light'].find((name) => url.searchParams.has(name)) ?? ''
  const file = path.join(PANEL, url.pathname === '/' ? 'index.html' : path.normalize(url.pathname))
  try {
    let content = await readFile(file)
    if (file.endsWith('index.html')) content = String(content).replace('<html', `<html class="${theme}"`).replace('<head>', `<head>${SHIM}`)
    response.writeHead(200, { 'content-type': TYPES[path.extname(file)], 'content-security-policy': POLICY })
    response.end(content)
  } catch {
    response.writeHead(404).end()
  }
}).listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}`))
