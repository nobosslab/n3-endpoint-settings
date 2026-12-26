// SPDX-License-Identifier: Apache-2.0
import { useEffect, useRef } from 'react'
import { mountPanel } from './panel.mjs'
import './panel.css'

type Props = {
  endpoint: string
  network: number
  allowedOrigins: readonly string[]
}

// The host supplies a fixed list of trusted public RPC origins. A feed
// reporting a new endpoint must not silently expand that permission.
export function RpcSettings({ endpoint, network, allowedOrigins }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const host = ref.current
    if (!host) return
    try {
      const panel = mountPanel(host, { endpoint, network, allowedOrigins })
      return () => panel.destroy()
    } catch {
      host.textContent = 'RPC settings unavailable for this endpoint.'
      return () => host.replaceChildren()
    }
  }, [endpoint, network, allowedOrigins])
  return <div ref={ref} />
}
