export type AnalyticsChoice = 'granted' | 'denied' | 'unset';
/** A default is not a persisted opt-in. Unknown region fails closed; privacy signals win. */
export function analyticsPolicy(stored: string, usDefault: boolean, privacySignal: boolean): AnalyticsChoice {
  if (privacySignal || stored === 'denied') return 'denied';
  if (stored === 'granted') return 'granted';
  return usDefault ? 'granted' : 'unset';
}
