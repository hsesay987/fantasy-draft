// How long to wait before the next safety poll of a screen that also gets live
// socket pushes. Poll fast only while the socket is down; while it is up, a slow
// poll catches anything a push missed. Never poll a hidden tab.
export function pollDelay(state: { connected: boolean; hidden: boolean }, fastMs: number, slowMs: number): number | null {
  if (state.hidden) return null;
  return state.connected ? slowMs : fastMs;
}
