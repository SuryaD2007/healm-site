// The Cuff inside its card (homepage v4, Task 12 follow-up, December 17, 2026). The owner's quality gates found the
// opened Cuff in the inside story running past its card's sides at the last steps, on a phone and on desktop alike
// (the stage is square at every size, so the framing is the same). Checked here, without a browser:
//   1. framing() (src/lib/cuff3d/stage.ts), the pose the live stage draws, keeps every visible part of the model
//      inside the square frame with a margin, from closed to fully open, at every width;
//   2. the stills drawn from it (scripts/render-cuff.mjs, src/assets/cuff/) keep the Cuff off the frame's edges too,
//      so the first frame and the fallback match the live Cuff.
// The page itself (each Cuff canvas or still no wider than its card, the Cuff's pixels off the card's sides, one note
// per figure) is checked in headless Chrome by scripts/page-audit.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { Group, Mesh, PerspectiveCamera, Vector3 } from 'three';
import { SIZES, STILLS, type Size } from '../src/lib/cuff3d/options.ts';
import { buildCuff } from '../src/lib/cuff3d/model.ts';
import { framing } from '../src/lib/cuff3d/stage.ts';

/** How far from the centre to the frame's edge the Cuff may reach: 1 is the edge, so 0.92 keeps 4% clear each side. */
const REACH = 0.92;
const OPEN_STEPS = [0, 0.2, 0.4, 0.5, 0.6, 0.8, 1];
const root = new URL('../', import.meta.url).pathname;

/** The model as the stage poses it, projected through its camera on a square canvas: the bounds in clip space. */
function bounds(size: Size, openness: number) {
  const f = framing('front', openness);
  const model = buildCuff({ finish: 'gold', size });
  const pose = new Group();
  pose.add(model.root);
  pose.rotation.x = f.tilt;
  model.setOpen(openness);
  pose.updateMatrixWorld(true);
  const camera = new PerspectiveCamera(f.fov, 1, 1, 1000);
  camera.position.set(...f.camera);
  camera.lookAt(new Vector3(...f.target));
  camera.updateMatrixWorld(true);
  camera.updateProjectionMatrix();
  const b = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  const v = new Vector3();
  model.root.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    const material = Array.isArray(o.material) ? o.material[0] : o.material;
    if (material && material.transparent && material.opacity < 0.05) return; // the lid, faded out as it lifts off
    const pos = o.geometry.getAttribute('position');
    if (!pos) return;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld).project(camera);
      b.left = Math.min(b.left, v.x);
      b.right = Math.max(b.right, v.x);
      b.bottom = Math.min(b.bottom, v.y);
      b.top = Math.max(b.top, v.y);
    }
  });
  model.dispose();
  return b;
}

test('framing: the live Cuff stays inside its square frame, closed to fully open, at every width', () => {
  for (const size of Object.keys(SIZES) as Size[]) {
    for (const t of OPEN_STEPS) {
      const b = bounds(size, t);
      const at = `${size}, open ${t}: x ${b.left.toFixed(3)} to ${b.right.toFixed(3)}, y ${b.bottom.toFixed(3)} to ${b.top.toFixed(3)}`;
      assert.ok(b.left >= -REACH && b.right <= REACH, `${at}: runs past the frame's sides`);
      assert.ok(b.bottom >= -REACH && b.top <= REACH, `${at}: runs past the frame's top or bottom`);
    }
  }
});

test('framing: opened, the Cuff still fills its frame (it is not pulled back to a speck)', () => {
  const b = bounds('pro', 1);
  assert.ok(b.right - b.left >= 1.5, `opened, the Cuff spans ${((b.right - b.left) / 2).toFixed(2)} of the frame's width; keep it at least 0.75`);
});

test('the stills: the Cuff keeps off every edge of its frame, so the fallback matches the live Cuff', async () => {
  for (const s of STILLS.filter((s) => s.view === 'front')) {
    const { data, info } = await sharp(`${root}src/assets/cuff/still-${s.key}.png`).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let x0 = info.width, x1 = -1, y0 = info.height, y1 = -1;
    for (let y = 0; y < info.height; y++) {
      for (let x = 0; x < info.width; x++) {
        if (data[(y * info.width + x) * 4 + 3]! <= 16) continue;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
    }
    const edge = (1 - REACH) / 2;
    const box = `x ${(x0 / info.width).toFixed(3)} to ${(x1 / info.width).toFixed(3)}, y ${(y0 / info.height).toFixed(3)} to ${(y1 / info.height).toFixed(3)}`;
    assert.ok(x0 / info.width >= edge && x1 / info.width <= 1 - edge, `still-${s.key}: ${box}: the Cuff runs past the sides`);
    assert.ok(y0 / info.height >= edge && y1 / info.height <= 1 - edge, `still-${s.key}: ${box}: the Cuff runs past the top or bottom`);
  }
});
