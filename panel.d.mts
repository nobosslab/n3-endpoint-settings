// SPDX-License-Identifier: Apache-2.0
export interface PanelOptions {
  endpoint: string
  network: number
  allowedOrigins: readonly string[]
  recording?: unknown
  recordedAt?: string
  expanded?: boolean
}
export function mountPanel(host: HTMLElement, options: PanelOptions): {
  setExpected(value: number | null): void
  destroy(): void
}
