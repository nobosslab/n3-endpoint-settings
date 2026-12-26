// SPDX-License-Identifier: Apache-2.0
// One public, read-only Neo N3 RPC method. No wallet, redirects or background polling.
const MAX_BYTES = 64 * 1024
const uint = (value, max = Number.MAX_SAFE_INTEGER) =>
  Number.isSafeInteger(value) && value >= 0 && value <= max ? value : null
const text = (value, max) => typeof value === 'string' && value.trim()
  ? value.trim().replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, max)
  : null

export function approvedOrigin(value, allowedOrigins) {
  let url
  try { url = new URL(value) } catch { throw new Error('Invalid RPC address.') }
  if (url.protocol !== 'https:' || url.username || url.password ||
      url.pathname !== '/' || url.search || url.hash ||
      !allowedOrigins.includes(url.origin)) {
    throw new Error('Select an approved public HTTPS origin.')
  }
  return url.origin
}

export function readVersion(reply) {
  if (reply?.jsonrpc !== '2.0' || reply.id !== 1) throw new Error('Unexpected JSON-RPC response.')
  if (reply.error != null) {
    const code = Number.isSafeInteger(reply.error.code) ? ' (' + reply.error.code + ')' : ''
    throw new Error('RPC rejected getversion' + code + '.')
  }
  const value = reply.result
  const p = value?.protocol
  const magic = uint(p?.network, 0xffffffff)
  if (magic === null) throw new Error('Network magic missing or invalid.')
  const rpc = value.rpc
  return {
    client: text(value.useragent, 96),
    network: magic,
    session: typeof rpc?.sessionenabled === 'boolean' ? rpc.sessionenabled : null,
    limit: uint(rpc?.maxiteratorresultitems),
    tcp: uint(value.tcpport, 65535),
    ws: uint(value.wsport, 65535),
    ms: uint(p.msperblock),
    validators: uint(p.validatorscount),
    transactions: uint(p.maxtransactionsperblock),
    pool: uint(p.memorypoolmaxtransactions),
    address: uint(p.addressversion, 255),
    trace: uint(p.maxtraceableblocks),
    validity: uint(p.maxvaliduntilblockincrement),
    forks: (Array.isArray(p.hardforks) ? p.hardforks.slice(0, 64) : [])
      .map(h => ({ name: text(h?.name, 48), height: uint(h?.blockheight) }))
      .filter(h => h.name && h.height !== null),
  }
}

async function bodyJSON(response) {
  if (!response.ok) throw new Error('HTTP ' + response.status + ' from the RPC endpoint.')
  const limitError = new Error('Response exceeds 64 KiB.')
  if (Number(response.headers.get('content-length')) > MAX_BYTES) throw limitError
  if (!response.body) throw new Error('Empty RPC response.')
  const reader = response.body.getReader()
  const decode = new TextDecoder()
  let bytes = 0
  let body = ''
  try {
    for (;;) {
      const part = await reader.read()
      if (part.done) break
      bytes += part.value.byteLength
      if (bytes > MAX_BYTES) {
        await reader.cancel()
        throw limitError
      }
      body += decode.decode(part.value, { stream: true })
    }
  } finally { reader.releaseLock() }
  try { return JSON.parse(body + decode.decode()) }
  catch { throw new Error('Malformed JSON response.') }
}

export async function fetchVersion(endpoint, allowedOrigins, signal, request = fetch) {
  const origin = approvedOrigin(endpoint, allowedOrigins)
  const response = await request(origin + '/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getversion', params: [] }),
    credentials: 'omit',
    cache: 'no-store',
    redirect: 'error',
    referrerPolicy: 'no-referrer',
    signal,
  })
  return readVersion(await bodyJSON(response))
}
