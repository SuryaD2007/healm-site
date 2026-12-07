// Reduce Motion holds everywhere (docs/REDUCED-MOTION.md): every source file under src that animates checks
// for it, or is listed below with the file that checks for it. Comments don't count: the sources are parsed
// and printed without them first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import ts from 'typescript';
import { prefersReducedMotion } from '../src/lib/motion.ts';

const root = new URL('../', import.meta.url).pathname;

/** The code of an .astro file: its frontmatter and its <script> blocks. Markup and <style> are left out. */
function astroCode(source: string): string[] {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source);
  const markup = source.slice(front?.[0].length ?? 0).replace(/<!--[\s\S]*?-->/g, '');
  const scripts = [...markup.matchAll(/<script\b([^>]*?)(?:\/>|>([\s\S]*?)<\/script>)/g)]
    .filter(([, attrs]) => !attrs.includes('application/ld+json'))
    .map(([, , body]) => body ?? '');
  return [front?.[1] ?? '', ...scripts];
}

interface Facts {
  /** Why the file counts as animating; empty if it doesn't. */
  animates: string[];
  checks: boolean;
  imports: string[];
  /** The code without its comments. */
  code: string;
}

function inspect(file: string, source: string): Facts {
  const animates = new Set<string>();
  const imports: string[] = [];
  let checks = false;
  const code: string[] = [];

  const imported = (specifier: string) => {
    imports.push(specifier);
    // "motion" is the third animation library the site may use (CLAUDE.md, Stack).
    if (/^(gsap|lenis|motion)(\/|$)/.test(specifier)) animates.add(`imports ${specifier}`);
  };

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      // `import type` is gone from the built script, so it neither animates nor mounts anything.
      if (node.importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword) imported(node.moduleSpecifier.text);
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
      const first = node.arguments[0];
      if (callee.kind === ts.SyntaxKind.ImportKeyword && first && ts.isStringLiteral(first)) imported(first.text);
      if (name === 'requestAnimationFrame' || name === 'useFrame') animates.add(`calls ${name}`);
      if (name === 'prefersReducedMotion') checks = true;
    }
    if (ts.isIdentifier(node) && node.text === 'FrameLoop') animates.add('uses FrameLoop');
    if (
      ts.isPropertyAssignment(node) && node.name.getText() === 'behavior' &&
      ts.isStringLiteral(node.initializer) && node.initializer.text === 'smooth'
    ) animates.add('scrolls smoothly');
    if (ts.isStringLiteralLike(node) && node.text.includes('prefers-reduced-motion')) checks = true;
    ts.forEachChild(node, visit);
  };

  const printer = ts.createPrinter({ removeComments: true });
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  for (const part of file.endsWith('.astro') ? astroCode(source) : [source]) {
    const parsed = ts.createSourceFile(file, part, ts.ScriptTarget.Latest, true, kind);
    visit(parsed);
    code.push(printer.printFile(parsed));
  }
  return { animates: [...animates], checks, imports, code: code.join('\n') };
}

const sources = new Map(
  readdirSync(`${root}src`, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.(ts|tsx|astro)$/.test(f))
    .map((f) => `src/${f}`)
    .sort()
    .map((f) => [f, inspect(f, readFileSync(root + f, 'utf8'))] as const),
);

/**
 * Files that animate and leave the Reduce Motion check to the caller that loads them. `specifier` is how the
 * caller imports the file, and `gate` is the check in the caller that keeps it from running.
 * Add a file here only if no path loads it without passing that check.
 */
const CHECKED_BY_CALLER: Record<string, { caller: string; specifier: string; gate: RegExp }> = {
  // GSAP pin, scrub and the smooth scroll to #scan. ScanChapter shows the plain section instead.
  'src/scripts/chapters/scan.ts': {
    caller: 'src/components/chapters/ScanChapter.astro',
    specifier: '@/scripts/chapters/scan',
    gate: /if \(prefersReducedMotion\(\)/,
  },
  // GSAP pin and scrub of the day strip. day.ts returns before it loads anything.
  'src/scripts/chapters/day-strip.ts': {
    caller: 'src/scripts/chapters/day.ts',
    specifier: '@/scripts/chapters/day-strip',
    gate: /\|\| prefersReducedMotion\(\)\)\s*return;/,
  },
  // The hero's FrameLoop. hero.ts passes `reduced`: no pointer, keys or demo, and the 3D never loads.
  'src/scripts/hero-scan.ts': {
    caller: 'src/scripts/hero.ts',
    specifier: '@/scripts/hero-scan',
    gate: /const reduced = prefersReducedMotion\(\);/,
  },
  // The 3D scene. mayRun3D() keeps it from loading; the ?poster= render that skips it is frozen.
  'src/three/HeadScene.tsx': {
    caller: 'src/scripts/hero.ts',
    specifier: '@/three/HeadScene',
    gate: /if \(prefersReducedMotion\(\)\)\s*return false;/,
  },
};

test('every file that animates checks Reduce Motion, itself or through its listed caller', () => {
  const unchecked = [...sources]
    .filter(([file, f]) => f.animates.length && !f.checks && !(file in CHECKED_BY_CALLER))
    .map(([file, f]) => `${file} (${f.animates.join(', ')})`);
  assert.deepEqual(unchecked, [], 'call prefersReducedMotion() (src/lib/motion.ts) and show a fade or the final state');
});

for (const [file, { caller, specifier, gate }] of Object.entries(CHECKED_BY_CALLER)) {
  test(`${file} is gated by ${caller}`, () => {
    const own = sources.get(file);
    const from = sources.get(caller);
    assert.ok(own, `${file} is gone: take it off the list`);
    assert.ok(own.animates.length && !own.checks, `${file} no longer needs to be on the list`);
    assert.ok(from, `${caller} is missing`);
    assert.ok(from.imports.includes(specifier), `${caller} no longer imports ${specifier}`);
    assert.ok(from.checks, `${caller} has no Reduce Motion check`);
    assert.match(from.code, gate, `${caller} lost the check that gates ${file}`);
  });

  test(`${file} is loaded only by ${caller}`, () => {
    const others = [...sources].filter(([f, facts]) => f !== caller && facts.imports.includes(specifier)).map(([f]) => f);
    assert.deepEqual(others, [], `these load ${file} without the listed check`);
  });
}

test('the scan finds the animated files it should', () => {
  // A broken parser would find nothing and pass the test above.
  for (const file of [
    'src/scripts/smooth.ts', 'src/scripts/chapters/scan.ts', 'src/scripts/tilt.ts', 'src/three/HeadScene.tsx',
    'src/components/Dial.astro', 'src/pages/styleguide.astro',
  ]) assert.ok(sources.get(file)?.animates.length, `${file} should count as animating`);
});

test('a mention in a comment is not a check', () => {
  const commented = inspect('a.ts', `// prefersReducedMotion() and prefers-reduced-motion
    /* matchMedia('(prefers-reduced-motion: reduce)') */
    requestAnimationFrame(tick);`);
  assert.deepEqual([commented.animates, commented.checks], [['calls requestAnimationFrame'], false]);

  const astro = inspect('a.astro', `---\n---\n<!-- <script>prefersReducedMotion()</script> -->
    <script type="application/ld+json" set:html={data} />
    <style>@media (prefers-reduced-motion: reduce) {}</style>
    <script>const go = () => import('lenis'); // prefersReducedMotion()
    </script>`);
  assert.deepEqual([astro.animates, astro.checks], [['imports lenis'], false]);
});

test('prefersReducedMotion() follows the media query, and is false without matchMedia', (t) => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'matchMedia');
  const stub = (value: unknown) => Object.defineProperty(globalThis, 'matchMedia', { value, configurable: true, writable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'matchMedia', original);
    else delete (globalThis as { matchMedia?: unknown }).matchMedia;
  });

  for (const reduce of [true, false]) {
    const asked: string[] = [];
    stub((query: string) => (asked.push(query), { matches: reduce }));
    assert.equal(prefersReducedMotion(), reduce);
    assert.deepEqual(asked, ['(prefers-reduced-motion: reduce)']);
  }

  stub(undefined);
  assert.equal(prefersReducedMotion(), false);
});
