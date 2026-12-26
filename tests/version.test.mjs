// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { approvedOrigin, fetchVersion, readVersion } from '../version.mjs'

const origins = ['https://mainnet1.neo.coz.io', 'https://testnet1.neo.coz.io']
const fixture = net => JSON.parse(readFileSync(new URL('../demo/' + net + '.json', import.meta.url)))
const sample = () => ({ jsonrpc: '2.0', id: 1, result: { protocol: { network: 1 } } })
const abort = new AbortController()

test('main and test recordings have different RPC session settings at the same cap', () => {
  const main = readVersion(fixture('mainnet'))
  const other = readVersion(fixture('testnet'))
  assert.deepEqual([main.network, other.network], [860833102, 894710606])
  assert.deepEqual([main.limit, other.limit], [100, 100])
  assert.deepEqual([main.session, other.session], [true, false])
  assert.equal(main.forks.length, 8)
  assert.equal(main.ws, null)
})

test('old responses can omit the entire rpc block', () => {
  const value = readVersion(sample())
  assert.equal(value.limit, null)
  assert.equal(value.session, null)
  assert.deepEqual(value.forks, [])
})

test('zero, disabled, missing and malformed are distinct', () => {
  const data = sample()
  data.result.rpc = { sessionenabled: false, maxiteratorresultitems: 0 }
  data.result.wsport = 0
  let value = readVersion(data)
  assert.equal(value.limit, 0)
  assert.equal(value.session, false)
  assert.equal(value.ws, 0)
  data.result.rpc = { sessionenabled: 'false', maxiteratorresultitems: -1 }
  data.result.wsport = 99999
  value = readVersion(data)
  assert.equal(value.limit, null)
  assert.equal(value.session, null)
  assert.equal(value.ws, null)
})

test('only version metadata is returned', () => {
  const data = sample()
  data.result.nonce = 123
  data.result.protocol.seedlist = ['sample']
  data.result.protocol.standbycommittee = ['sample']
  data.result.useragent = '/a\u202eb/\r\n'
  const value = readVersion(data)
  assert.equal(value.client, '/ab/')
  assert.equal('nonce' in value || 'seedlist' in value || 'standbycommittee' in value, false)
})

test('ignore malformed hard fork rows', () => {
  const data = sample()
  data.result.protocol.hardforks = [null, {}, { name: 'first', blockheight: 0 }, { name: 'bad', blockheight: -1 }]
  assert.deepEqual(readVersion(data).forks, [{ name: 'first', height: 0 }])
})

test('invalid network and protocol replies cannot silently match', () => {
  for (const network of [null, undefined, true, '1', -1, 0x100000000, 1.1]) {
    const data = sample()
    data.result.protocol.network = network
    assert.throws(() => readVersion(data), /Network magic/)
  }
  for (const value of [null, {}, { ...sample(), id: '1' }, { ...sample(), jsonrpc: '1.0' }]) {
    assert.throws(() => readVersion(value), /Unexpected/)
  }
  assert.throws(() => readVersion({ ...sample(), error: { code: -32601 } }), /-32601/)
})

test('only exact allowed public HTTPS origins, no paths or embedded credentials', () => {
  assert.equal(approvedOrigin(origins[0] + ':443/', origins), origins[0])
  for (const invalid of ['http://mainnet1.neo.coz.io', 'https://example.org',
    origins[0] + '/rpc', origins[0] + '?id=one', origins[0] + '#x',
    'https://example@mainnet1.neo.coz.io', origins[0] + ':1234', 'malformed']) {
    assert.throws(() => approvedOrigin(invalid, origins))
  }
})

test('an unlisted origin never reaches fetch', async () => {
  let calls = 0
  await assert.rejects(fetchVersion('https://example.org', origins, abort.signal, () => { calls++ }))
  assert.equal(calls, 0)
})

test('exactly one anonymous getversion request when called', async () => {
  const calls = []
  const answer = await fetchVersion(origins[0], origins, abort.signal, async (url, options) => {
    calls.push({ url, options })
    return Response.json(fixture('mainnet'))
  })
  assert.equal(calls.length, 1)
  const { url, options } = calls[0]
  assert.equal(url, origins[0] + '/')
  assert.equal(options.method, 'POST')
  assert.equal(options.redirect, 'error')
  assert.equal(options.credentials, 'omit')
  assert.equal(options.referrerPolicy, 'no-referrer')
  assert.equal(options.signal, abort.signal)
  assert.deepEqual(JSON.parse(options.body), { jsonrpc: '2.0', id: 1, method: 'getversion', params: [] })
  assert.equal(answer.session, true)
})

test('HTTP error, JSON error, stream size and header size are bounded', async () => {
  for (const [response, pattern] of [
    [new Response('', { status: 503 }), /HTTP 503/],
    [new Response('invalid'), /Malformed/],
    [new Response('x'.repeat(65537)), /64 KiB/],
    [new Response('{}', { headers: { 'content-length': '99999' } }), /64 KiB/],
  ]) {
    await assert.rejects(fetchVersion(origins[0], origins, abort.signal, () => response), pattern)
  }
})
