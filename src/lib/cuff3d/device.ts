/**
 * Can this browser draw the live Cuff? One rule for the page, shared by every Cuff stage (src/scripts/cuff-stage.ts)
 * and by the scroll stories that drive one (src/lib/scroll-story.ts, Task 5), so a story pins only where its 3D runs.
 * No three.js here. Ask only after first paint: the first WebGL context starts the GPU process.
 */

/** One probe per document, released at once. */
const probed = new WeakMap<object, boolean>();

export function hasWebGL(): boolean {
  const doc = document;
  const known = probed.get(doc);
  if (known !== undefined) return known;
  let works = false;
  try {
    const gl = doc.createElement('canvas').getContext('webgl2');
    works = !!gl;
    gl?.getExtension?.('WEBGL_lose_context')?.loseContext?.();
  } catch {
    // A browser that throws here can't draw the Cuff either; one that throws only on release still can.
  }
  probed.set(doc, works);
  return works;
}

/** Save-Data, two cores or less, or under 2 GB of memory: keep the still. */
export function lowPower(): boolean {
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (nav.connection?.saveData) return true;
  if ((nav.hardwareConcurrency ?? 4) <= 2) return true;
  return nav.deviceMemory !== undefined && nav.deviceMemory < 2;
}
