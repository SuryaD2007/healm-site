// Draws one frame of the live Cuff for scripts/render-cuff.mjs, from the query string:
//   ?finish=gold&size=pro&view=front[&open=0.6][&highlight=sensor,temp][&display=time]
// Sets the title to "cuff-ready" once the frame is on screen (or "cuff-failed: ..." if it could not draw).
import { mountCuff } from '../src/lib/cuff3d/stage';
import { CUFF_PARTS, DISPLAY_MODES, isFinish, isSize, isView, type CuffPart, type DisplayMode } from '../src/lib/cuff3d/options';

const q = new URLSearchParams(location.search);
const finish = q.get('finish');
const size = q.get('size');
const view = q.get('view');
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

try {
  const cuff = await mountCuff(document.getElementById('stage')!, {
    finish: isFinish(finish) ? finish : 'gold',
    size: isSize(size) ? size : 'pro',
    view: isView(view) ? view : 'front',
    turn: false,
  });
  const open = Number(q.get('open') ?? 0);
  if (open > 0) cuff.open(open);
  const parts = (q.get('highlight') ?? '').split(',').filter((p): p is CuffPart => CUFF_PARTS.includes(p as CuffPart));
  if (parts.length) cuff.highlight(parts);
  const display = q.get('display');
  if (display && DISPLAY_MODES.includes(display as DisplayMode)) cuff.setDisplay(display as DisplayMode);
  // Let any change finish (a glow or the display fades in over half a second), then two more frames.
  if (parts.length || display) await new Promise((r) => setTimeout(r, 900));
  await frame();
  await frame();
  document.title = 'cuff-ready';
} catch (error) {
  document.title = `cuff-failed: ${error instanceof Error ? error.message : String(error)}`;
}
