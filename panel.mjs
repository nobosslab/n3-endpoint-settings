// SPDX-License-Identifier: Apache-2.0
import { approvedOrigin, fetchVersion, readVersion } from './version.mjs'

const number = new Intl.NumberFormat('en-US')
const count = n => n == null ? null : number.format(n)
const networkNames = new Map([[860833102, 'MainNet'], [894710606, 'TestNet']])

function fields(container, rows) {
  container.replaceChildren()
  for (const [label, value] of rows) {
    const field = document.createElement('div')
    const dt = document.createElement('dt')
    const dd = document.createElement('dd')
    dt.textContent = label
    dd.textContent = value ?? 'Unreported'
    if (value == null) dd.className = 'n3-absent'
    field.append(dt, dd)
    container.append(field)
  }
}

export function mountPanel(host, options) {
  const { endpoint, allowedOrigins, network, recording, recordedAt, expanded = false } = options
  const allowed = [...allowedOrigins]
  const origin = approvedOrigin(endpoint, allowed)
  let expected = network
  const snapshot = recording ? readVersion(recording) : null
  let data = snapshot
  let when = ''
  let active = null
  let disposed = false
  let timer
  const card = document.createElement('details')
  card.className = 'n3-card'
  // Only constant markup goes through the HTML parser. RPC values use textContent.
  card.innerHTML = [
    '<summary><span class="n3-network"></span><span class="n3-domain"></span>',
    '<span class="n3-state"></span><span aria-hidden="true" class="n3-arrow"></span></summary>',
    '<div class="n3-inner">',
    '<p role="status" class="n3-status"></p><p class="n3-warning"></p>',
    '<section class="n3-data"><dl class="n3-primary"></dl>',
    '<details class="n3-more"><summary>Protocol and ports</summary>',
    '<dl class="n3-additional"></dl><h4>Reported hard forks</h4>',
    '<ol class="n3-forks"></ol></details></section>',
    '<div class="n3-actions"><span class="n3-source"></span>',
    '<button type="button" class="n3-restore">Use recording</button>',
    '<button type="button" class="n3-refresh">Read live</button></div></div>',
  ].join('')
  const el = key => card.querySelector('.n3-' + key)
  const status = el('status')
  const refresh = el('refresh')
  const restore = el('restore')
  const state = el('state')
  el('domain').textContent = new URL(origin).host
  refresh.setAttribute('aria-label', 'Read live settings from ' + new URL(origin).host)

  function paint() {
    const busy = active !== null
    const mismatch = !!data && expected != null && data.network !== expected
    const session = data?.session === true ? 'On' : data?.session === false ? 'Off' : null
    el('network').textContent = networkNames.get(network) || 'Neo N3'
    el('source').textContent = !data ? 'No data yet'
      : data === snapshot ? 'Recorded · ' + (recordedAt || 'sample') : 'Live read · ' + when
    refresh.disabled = busy
    refresh.textContent = busy ? 'Reading…' : 'Read live'
    restore.hidden = !snapshot || data === snapshot || busy
    state.textContent = mismatch ? 'Network mismatch' : busy ? 'Reading…'
      : !data ? 'View settings' : session ? 'Sessions ' + session.toLowerCase() : 'Sessions unknown'
    state.dataset.tone = mismatch ? 'warn' : session === 'On' ? 'on' : 'quiet'
    card.setAttribute('aria-busy', String(busy))
    el('warning').hidden = !mismatch
    el('warning').textContent = mismatch
      ? 'Expected ' + (networkNames.get(expected) || 'network') + ' (' + expected +
        '). This node reports ' + data.network + '. Check the endpoint before use.' : ''
    el('data').hidden = !data
    if (!data) return
    fields(el('primary'), [
      ['RPC sessions', session],
      ['Iterator limit', count(data.limit)],
      ['Network magic', data.network],
      ['Client', data.client],
    ])
    fields(el('additional'), [
      ['Block time', data.ms == null ? null : count(data.ms) + ' ms'],
      ['Validators', count(data.validators)],
      ['Transactions / block', count(data.transactions)],
      ['Mempool capacity', count(data.pool)],
      ['P2P TCP port', data.tcp],
      ['P2P WebSocket port', data.ws],
      ['Address version', data.address],
      ['Traceable blocks', count(data.trace)],
      ['ValidUntilBlock increment', count(data.validity)],
    ])
    const forks = el('forks')
    forks.replaceChildren()
    for (const fork of data.forks) {
      const row = document.createElement('li')
      const height = document.createElement('span')
      height.textContent = count(fork.height)
      row.append(fork.name, height)
      forks.append(row)
    }
    card.querySelector('h4').hidden = !data.forks.length
  }

  function cancel() {
    clearTimeout(timer)
    const previous = active
    active = null
    previous?.abort()
  }

  async function load() {
    if (disposed || active) return
    const controller = new AbortController()
    active = controller
    timer = setTimeout(() => controller.abort(), 8000)
    status.textContent = ''
    paint()
    try {
      const reply = await fetchVersion(origin, allowed, controller.signal)
      if (active !== controller) return
      data = reply
      when = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
      status.textContent = 'Settings updated.'
    } catch (error) {
      if (active !== controller) return
      const why = controller.signal.aborted ? 'Request timed out.'
        : error instanceof TypeError ? 'The browser could not reach the endpoint. Check CORS or connectivity.'
        : error.message
      status.textContent = why + (data ? ' Showing the previous result.' : ' Try again.')
    } finally {
      if (active === controller) {
        clearTimeout(timer)
        active = null
        paint()
      }
    }
  }

  card.addEventListener('toggle', event => {
    if (disposed || event.target !== card) return
    if (!card.open) {
      cancel()
      paint()
    } else if (!data) {
      load()
    }
  })
  refresh.addEventListener('click', load)
  restore.addEventListener('click', () => {
    cancel()
    data = snapshot
    status.textContent = ''
    paint()
  })
  host.replaceChildren(card)
  paint()
  card.open = Boolean(expanded)
  return {
    setExpected(value) {
      expected = value ?? network
      paint()
    },
    destroy() {
      disposed = true
      cancel()
      card.remove()
    },
  }
}
