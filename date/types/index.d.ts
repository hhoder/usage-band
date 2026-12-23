export type Limit = { kind: string; percentUsed: number; resetsAt?: string }

/** The last known figures, and when the last reply ended (ms since the epoch). */
export type Last = { limits: Limit[]; at?: number }

declare module 'claude-code' {
  interface PluginState {
    '·': { last: Last }
  }
}
