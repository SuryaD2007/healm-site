/**
 * The rules of the "60 fps on an iPhone" check (scripts/frame-check.mjs; docs/superpowers/plans/2026-12-14-homepage-v4.md,
 * Tasks 12 and 22): each section of the home page, during a steady scroll in phone emulation with a 4x CPU slowdown,
 * must have under 5% dropped frames and no task over 50 ms, reported per section; and the motion rules the scroll can
 * break (one live WebGL renderer, nothing left faded out, Reduce Motion fades only). Pure, so tests/frame-check.test.ts
 * runs them on made-up events.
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

// ------------------------------------------------------------------------------------------------
// A whole trace, judged section by section (Task 22: the numbers per section)
// ------------------------------------------------------------------------------------------------

/** A Chrome trace event, as much of it as the check reads. */
export interface TraceEvent {
  name: string;
  cat?: string;
  ph?: string;
  pid?: number;
  tid?: number;
  ts: number;
  dur?: number;
  /** Thread time: how long the thread was on a CPU during the event, in µs, where Chrome writes it. */
  tdur?: number;
}

/** One section's numbers over the time it was on screen. */
export interface SectionRow {
  id: string;
  /** How long it was on screen, in ms. */
  ms: number;
  /** The 60 Hz frames in that time, and how many the main thread left no room for. */
  frames: number;
  dropped: number;
  droppedPercent: number;
  /** The longest main-thread task while it was on screen, in ms, and every one over the limit. */
  longest: number;
  long: number[];
  /**
   * Each of those long tasks' time on a CPU, in ms, in the same order (null where the trace has no thread time). For
   * the report only: a task that spent most of its wall time waiting for a CPU says the machine was busy. The verdict
   * goes by the wall clock alone.
   */
  longCpu: (number | null)[];
  /** The frames Chrome drew a second while it was on screen: context, not judged (see the top of this file). */
  drawnFps: number;
  pass: boolean;
}

const isTask = (e: TraceEvent) => e.ph === 'X' && (e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') && !!e.dur;

/** Tasks in time order with each one that runs inside another dropped: Chrome writes one task as a RunTask with a ThreadControllerImpl::RunTask inside it. */
function outerTasks<T extends TaskEvent>(tasks: readonly T[]): T[] {
  const out: T[] = [];
  let end = -Infinity;
  for (const t of [...tasks].sort((a, b) => a.ts - b.ts || b.dur - a.dur)) {
    if (t.ts + t.dur <= end) continue;
    out.push(t);
    end = t.ts + t.dur;
  }
  return out;
}

/**
 * Each section's numbers from one traced scroll: the page's main thread is the one that wrote the fc:start mark; its
 * tasks are judged against each section's windows (sectionWindows). A task counts for every section on screen at any
 * moment while it ran, and a task inside another is the same task. Sections come out in the order they came on screen.
 */
export function judgeTrace(events: readonly TraceEvent[]): SectionRow[] {
  const isMark = (e: TraceEvent) => !!e.cat?.includes('blink.user_timing') && e.ph !== 'M';
  const startMark = events.find((e) => e.name === 'fc:start' && isMark(e));
  if (!startMark) throw new Error('the trace has no fc:start mark');
  const main = { pid: startMark.pid, tid: startMark.tid };
  const marks = events.filter((e) => e.pid === main.pid && isMark(e) && e.name.startsWith('fc:'));
  const { list } = sectionWindows(marks);
  const drawn = events.filter((e) => e.pid === main.pid && e.name === 'DrawFrame');
  const tasks = outerTasks(events.filter((e) => e.pid === main.pid && e.tid === main.tid && isTask(e)) as (TraceEvent & { dur: number })[]);
  const stretches = busyStretches(tasks);
  const per = new Map<
    string,
    { us: number; frames: number; dropped: number; drawn: number; longest: number; long: number[]; longCpu: (number | null)[]; seen: Set<TraceEvent> }
  >();
  for (const w of list) {
    const r = per.get(w.id) ?? { us: 0, frames: 0, dropped: 0, drawn: 0, longest: 0, long: [], longCpu: [], seen: new Set() };
    r.us += w.to - w.from;
    r.frames += Math.round((w.to - w.from) / FRAME_US);
    r.dropped += framesBlocked(stretches, w.from, w.to);
    r.drawn += drawn.filter((e) => e.ts >= w.from && e.ts < w.to).length;
    for (const t of tasks) {
      if (t.ts >= w.to || t.ts + t.dur <= w.from || r.seen.has(t)) continue;
      r.seen.add(t);
      const taskMs = t.dur / 1000;
      if (taskMs > r.longest) r.longest = taskMs;
      if (taskMs > LIMITS.taskMs) {
        r.long.push(Math.round(taskMs));
        r.longCpu.push(typeof t.tdur === 'number' ? Math.round(t.tdur / 1000) : null);
      }
    }
    per.set(w.id, r);
  }
  return [...per].map(([id, r]) => ({
    id,
    ms: Math.round(r.us / 1000),
    frames: r.frames,
    dropped: r.dropped,
    droppedPercent: r.frames ? Math.round((1000 * r.dropped) / r.frames) / 10 : 0,
    longest: Math.round(r.longest * 10) / 10,
    long: r.long,
    longCpu: r.longCpu,
    drawnFps: Math.round((r.drawn * 1e6) / Math.max(r.us, 1)),
    pass: sectionVerdict(r),
  }));
}

/**
 * The worst of several runs, section by section: the run with the higher dropped share gives the frame numbers, the
 * longest task and the lowest drawn rate of any run stand, every long task is listed, and a section that failed once
 * fails. Sections keep the order they first appeared in.
 */
export function worstRuns(runs: readonly (readonly SectionRow[])[]): SectionRow[] {
  const by = new Map<string, SectionRow>();
  for (const rows of runs) {
    for (const r of rows) {
      const w = by.get(r.id);
      if (!w) {
        by.set(r.id, { ...r, long: [...r.long], longCpu: [...r.longCpu] });
        continue;
      }
      const pick = r.droppedPercent > w.droppedPercent ? r : w;
      by.set(r.id, {
        ...w,
        frames: pick.frames,
        dropped: pick.dropped,
        droppedPercent: pick.droppedPercent,
        longest: Math.max(r.longest, w.longest),
        long: [...w.long, ...r.long],
        longCpu: [...w.longCpu, ...r.longCpu],
        drawnFps: Math.min(r.drawnFps, w.drawnFps),
        pass: r.pass && w.pass,
      });
    }
  }
  return [...by.values()];
}

/**
 * The per-section report: a header line, then each section in page order (the site header, the home sections as
 * `names` lists them, the footer) with its time on screen, frames, dropped frames and share, longest task, Chrome's
 * drawn rate and its result; then each named section never seen on screen, which fails.
 */
export function sectionTable(rows: readonly SectionRow[], names: readonly string[]): { lines: string[]; failed: boolean; unseen: string[] } {
  const order = ['SiteHeader', ...names, 'SiteFooter'];
  const sorted = [...rows].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
  const unseen = names.filter((id) => !rows.some((r) => r.id === id));
  const width = Math.max(18, ...[...rows.map((r) => r.id), ...unseen].map((id) => id.length + 2));
  const pad = (s: string | number, n: number) => String(s).padEnd(n);
  const lines = [`${pad('section', width)}${pad('on screen', 11)}${pad('frames', 8)}${pad('dropped', 14)}${pad('longest task', 14)}${pad('Chrome drew', 13)}result`];
  const task = (ms: number, cpu: number | null | undefined) => `${ms} ms${typeof cpu === 'number' ? ` (${cpu} ms on the CPU)` : ''}`;
  for (const r of sorted) {
    const long = r.long.map((ms, i) => task(ms, r.longCpu[i])).join(', ');
    const result = r.pass ? 'pass' : `FAIL${r.long.length ? ` (tasks over ${LIMITS.taskMs} ms: ${long})` : ''}`;
    lines.push(
      `${pad(r.id, width)}${pad(`${r.ms} ms`, 11)}${pad(r.frames, 8)}${pad(`${r.dropped} (${r.droppedPercent}%)`, 14)}${pad(`${r.longest} ms`, 14)}${pad(`${r.drawnFps} fps`, 13)}${result}`,
    );
  }
  for (const id of unseen) lines.push(`${pad(id, width)}not on screen during the scroll: FAIL`);
  return { lines, failed: rows.some((r) => !r.pass) || unseen.length > 0, unseen };
}

// ------------------------------------------------------------------------------------------------
// The motion rules the scroll checks on the way (Task 22)
// ------------------------------------------------------------------------------------------------

/** What the page did during a scroll, as the page side of scripts/frame-check.mjs saw it. */
export interface MotionWatch {
  /** The most 3D stages live at once ([data-cuff-state=live]): each is a WebGL renderer drawing. */
  liveMax: number;
  /** Elements still faded out (an inline opacity under 1) once the page has been scrolled to the bottom and settled. */
  hidden: string[];
}

/** What the page did during a scroll under Reduce Motion. */
export interface ReducedWatch {
  /** Sections that pinned. */
  pinned: string[];
  /** Whether smooth scrolling (lenis) started. */
  smooth: boolean;
  /** Elements whose inline transform changed with the scroll. */
  moved: string[];
  /** Elements whose numbers changed with the scroll. */
  counted: string[];
}

/**
 * The motion rules a scroll can break (the plan's Task 22): at most one live WebGL renderer; with every reveal played,
 * nothing left faded out; and under Reduce Motion no pinning, no smooth scroll, nothing moved and nothing counted, so
 * fades are all that's left.
 */
export function motionProblems(watch: MotionWatch, reduced?: ReducedWatch): string[] {
  const out: string[] = [];
  if (watch.liveMax > 1) out.push(`${watch.liveMax} live WebGL renderers at once (at most one)`);
  if (watch.hidden.length) out.push(`still faded out after the scroll: ${watch.hidden.join(', ')}`);
  if (reduced) {
    if (reduced.pinned.length) out.push(`Reduce Motion: pinned: ${reduced.pinned.join(', ')}`);
    if (reduced.smooth) out.push('Reduce Motion: smooth scroll is on');
    if (reduced.moved.length) out.push(`Reduce Motion: moved with the scroll: ${reduced.moved.join(', ')}`);
    if (reduced.counted.length) out.push(`Reduce Motion: counted: ${reduced.counted.join(', ')}`);
  }
  return out;
}
