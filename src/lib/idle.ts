/**
 * Work that must stay off the first paint (the WebGL probe, the 3D, the scroll kit) runs here: after the page's first
 * contentful paint, in the browser's next quiet moment (homepage v4, Task 12). requestIdleCallback alone is not
 * enough: Chrome idles before the first frame while it waits for the hero image, and the WebGL probe (about 2 s in
 * software WebGL) then held first paint back. The paint is the browser's own first-contentful-paint entry; a browser
 * without paint timing waits for the load event instead. tests/idle.test.ts holds the order.
 */
interface PaintList {
  getEntriesByName(name: string): readonly unknown[];
}
interface Observer {
  observe(o: { type: string; buffered?: boolean }): void;
  disconnect(): void;
}
interface Scheduler {
  setTimeout: (fn: () => void, ms?: number) => unknown;
  requestIdleCallback?: (fn: () => void, o?: { timeout: number }) => unknown;
  PerformanceObserver?: { new (cb: (list: PaintList) => void): Observer; readonly supportedEntryTypes?: readonly string[] };
  document?: { readyState: string };
  addEventListener?: (type: string, fn: () => void, o?: { once: boolean }) => void;
}

/** The longest an idle wait may take once the page has painted. */
const IDLE_TIMEOUT_MS = 1500;
/** Where there is no requestIdleCallback (Safari): a short wait instead. */
const NO_IDLE_MS = 200;
const FCP = 'first-contentful-paint';

export function afterPaint(fn: () => void, g: Scheduler = globalThis as unknown as Scheduler): void {
  const quiet = () => {
    if (g.requestIdleCallback) g.requestIdleCallback(fn, { timeout: IDLE_TIMEOUT_MS });
    else g.setTimeout(fn, NO_IDLE_MS);
  };
  const PO = g.PerformanceObserver;
  if (PO?.supportedEntryTypes?.includes('paint')) {
    let done = false;
    // `buffered` hands over a paint that has already happened, at once.
    const observer: Observer = new PO((list) => {
      if (done || !list.getEntriesByName(FCP).length) return;
      done = true;
      queueMicrotask(() => observer.disconnect());
      quiet();
    });
    observer.observe({ type: 'paint', buffered: true });
    return;
  }
  if (g.document?.readyState === 'complete') g.setTimeout(quiet, 0);
  else g.addEventListener?.('load', () => g.setTimeout(quiet, 0), { once: true });
}
