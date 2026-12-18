/**
 * The rules of the "60 fps on an iPhone" check (scripts/frame-check.mjs; docs/superpowers/plans/2026-12-14-homepage-v4.md,
 * Task 12): each section of the home page, during a steady scroll in phone emulation with a 4x CPU slowdown, must have
 * under 5% dropped frames and no task over 50 ms. Pure, so tests/frame-check.test.ts runs them on made-up events.
 *
 * Dropped frames are counted against a 60 Hz display from the page's own main thread: a stretch of main-thread work
 * L long leaves no room for floor(L / 16.7 ms) frames. That is the part a page controls (its script, style, layout and
 * paint, made 4x slower). Chrome's own count of the frames it drew measures the machine as much as the page: headless
 * Chrome on a busy Mac draws far fewer than 60 a second even on a still page, so the check reports it for context
 * and calibrates it on a plain page, but does not judge by it.
 *
 * Times are in µs, as Chrome's trace writes them. No DOM, no Node APIs.
 */

export const LIMITS = { droppedPercent: 5, taskMs: 50 } as const;

/** One frame at 60 Hz, in µs. */
export const FRAME_US = 1e6 / 60;

export interface TaskEvent {
  ts: number;
  dur: number;
}

/**
 * The main thread's busy stretches, [start, end] in µs, in time order: its tasks, with back-to-back ones (under 1 ms
 * apart) joined, since a frame can't start between them either.
 */
export function busyStretches(tasks: readonly TaskEvent[]): [number, number][] {
  const out: [number, number][] = [];
  for (const t of [...tasks].sort((a, b) => a.ts - b.ts)) {
    const last = out[out.length - 1];
    if (last && t.ts - last[1] < 1000) last[1] = Math.max(last[1], t.ts + t.dur);
    else out.push([t.ts, t.ts + t.dur]);
  }
  return out;
}

/** The 60 Hz frames the window [from, to) loses to the main thread: each stretch busy L µs inside it blocks floor(L / FRAME_US). */
export function framesBlocked(stretches: readonly (readonly [number, number])[], from: number, to: number): number {
  let blocked = 0;
  for (const [a, b] of stretches) {
    const inside = Math.min(b, to) - Math.max(a, from);
    if (inside > 0) blocked += Math.floor(inside / FRAME_US);
  }
  return blocked;
}

export interface Mark {
  name: string;
  ts: number;
}

export interface SectionWindow {
  id: string;
  from: number;
  to: number;
}

/**
 * When each section was on screen: from each fc:in:<id> mark to its fc:out:<id>, or to fc:end, counting only marks
 * between fc:start and fc:end. A repeated fc:in (Chrome can write a mark twice) is ignored.
 */
export function sectionWindows(marks: readonly Mark[]): { start: number; end: number; list: SectionWindow[] } {
  const sorted = [...marks].sort((a, b) => a.ts - b.ts);
  const start = sorted.find((m) => m.name === 'fc:start')?.ts;
  const end = sorted.findLast((m) => m.name === 'fc:end')?.ts;
  if (start === undefined || end === undefined) throw new Error('the trace is missing its start or end mark');
  const list: SectionWindow[] = [];
  const open = new Map<string, number>();
  for (const m of sorted) {
    if (m.ts < start || m.ts > end) continue;
    const found = /^fc:(in|out):(.+)$/.exec(m.name);
    if (!found) continue;
    const [, kind, id] = found as unknown as [string, 'in' | 'out', string];
    if (kind === 'in' && !open.has(id)) open.set(id, m.ts);
    else if (kind === 'out' && open.has(id)) {
      list.push({ id, from: open.get(id)!, to: m.ts });
      open.delete(id);
    }
  }
  for (const [id, from] of open) list.push({ id, from, to: end });
  list.sort((a, b) => a.from - b.from || a.to - b.to);
  return { start, end, list };
}

/** A section passes with frames to judge, under 5% of them dropped, and no task over 50 ms. */
export function sectionVerdict(r: { frames: number; dropped: number; longest: number }): boolean {
  return r.frames > 0 && (100 * r.dropped) / r.frames < LIMITS.droppedPercent && r.longest <= LIMITS.taskMs;
}
