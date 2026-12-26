// The owner's go-live settings (docs/GO_LIVE.md) and whether each is set. Pure: reads only its arguments.
// Reasons never echo a value, so no URL, query string, hash or secret can show.
import { testFlightProblem } from './testflight.ts';

export type GoLiveState = 'set' | 'unset' | 'invalid';
export interface GoLiveRow {
  name: string;
  state: GoLiveState;
  reason?: string;
}

export interface GoLiveSettings {
  waitlistUrl: string | null;
  testFlightUrl: string | null;
  appStoreId: string | null;
  waitlistCount: { minToShow: number | null; roundTo: number | null };
}

const row = (name: string, state: GoLiveState, reason?: string): GoLiveRow =>
  reason && state === 'invalid' ? { name, state, reason } : { name, state };

function waitlistUrlRow(url: string | null): GoLiveRow {
  const name = 'waitlistUrl';
  if (!url || url.includes('REPLACE-WITH')) return row(name, 'unset');
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return row(name, 'invalid', 'the waitlist URL does not parse');
  }
  if (parsed.protocol !== 'https:') return row(name, 'invalid', 'the waitlist URL must be https');
  return row(name, 'set');
}

function testFlightRow(url: string | null): GoLiveRow {
  const name = 'testFlightUrl';
  if (url === null || url === '') return row(name, 'unset');
  // testFlightProblem's text is fixed and names no value, so it is safe to show.
  const problem = testFlightProblem(url);
  return problem ? row(name, 'invalid', problem) : row(name, 'set');
}

function countRow(name: string, value: number | null): GoLiveRow {
  if (value === null) return row(name, 'unset');
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1)
    return row(name, 'invalid', 'must be a whole number of 1 or more');
  return row(name, 'set');
}

function appStoreRow(id: string | null): GoLiveRow {
  if (id === null) return row('appStoreId', 'unset');
  return /^\d+$/.test(String(id)) ? row('appStoreId', 'set') : row('appStoreId', 'invalid', 'the App Store ID must be digits only');
}

export function goLiveStatus(settings: GoLiveSettings, waitlistReady: boolean): GoLiveRow[] {
  return [
    waitlistUrlRow(settings.waitlistUrl),
    row('waitlistReady', waitlistReady === true ? 'set' : 'unset'),
    testFlightRow(settings.testFlightUrl),
    appStoreRow(settings.appStoreId),
    countRow('waitlistCount.minToShow', settings.waitlistCount.minToShow),
    countRow('waitlistCount.roundTo', settings.waitlistCount.roundTo),
  ];
}

/** What each group needs: `needed` must be set; `optional` may be unset, but not invalid. */
const groups: Record<string, { needed: string[]; optional: string[] }> = {
  waitlist: { needed: ['waitlistUrl', 'waitlistReady'], optional: ['waitlistCount.minToShow', 'waitlistCount.roundTo'] },
  testflight: { needed: ['testFlightUrl'], optional: [] },
};

/** The names of the group's settings that still block it (empty when ready), or null for an unknown group. */
export function requiredMissing(rows: GoLiveRow[], group: string | undefined): string[] | null {
  if (group === undefined || !Object.hasOwn(groups, group)) return null;
  const { needed, optional } = groups[group];
  const state = (name: string) => rows.find((r) => r.name === name)?.state;
  return [...needed.filter((n) => state(n) !== 'set'), ...optional.filter((n) => state(n) === 'invalid')];
}

/** One readout line: "name: state", or "name: invalid (reason)". */
export function formatRow(r: GoLiveRow): string {
  return r.state === 'invalid' && r.reason ? `${r.name}: invalid (${r.reason})` : `${r.name}: ${r.state}`;
}
