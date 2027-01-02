// Loads the worker the way Orca does, against Orca's own checks. Run with `orca plugin test .`.
import assert from 'node:assert/strict'
import { mockHost, mountWorker, test } from 'orca/testing'
import * as worker from '../worker/main.mjs'

const capabilities = ['automation:read', 'automation:write']

test('the worker asks Orca only for what its manifest declares', async () => {
  const host = mockHost({
    capabilities,
    results: {
      'automation.list': { automations: [], truncated: false },
      'automation.update': { updated: true }
    }
  })
  const mounted = await mountWorker(worker, { host })
  const pulse = (await mounted.request('pulse', {})) as { truncated: boolean }
  assert.equal(pulse.truncated, false)
  assert.deepEqual(await mounted.request('setEnabled', { id: 'a', enabled: false }), { updated: true })
  await assert.rejects(mounted.request('runs', { cursor: 'x; rm' }), { code: 'invalid_params' })
  assert.deepEqual(mounted.refusals, [])
})
