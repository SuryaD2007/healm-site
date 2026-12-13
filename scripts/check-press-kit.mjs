// Checks the built press kit zip (rules: src/lib/press-check.ts). Run after `npm run build`.
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { checkPressKit } from '../src/lib/press-check.ts';
import { pressFiles, pressZip } from '../src/lib/press.ts';
import { site } from '../src/lib/site.ts';
import { readZip } from '../src/lib/zip.ts';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const zipPath = path(`../dist/${pressZip}`);

if (!existsSync(zipPath)) {
  console.error(`check-press-kit: dist/${pressZip} is missing. Run \`npm run build\` first.`);
  process.exit(1);
}

let entries;
try {
  entries = readZip(new Uint8Array(readFileSync(zipPath)));
} catch (e) {
  console.error(`check-press-kit: ${e.message}`);
  process.exit(1);
}

const files = pressFiles().map(([from, name]) => [name, new Uint8Array(readFileSync(path(`../public/press/${from}`)))]);
const problems = checkPressKit(entries, { files, email: site.email });
for (const { rule, detail } of problems) console.log(`${rule}: ${detail}`);

if (problems.length > 0) {
  console.error(`check-press-kit: ${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`check-press-kit: ok: ${entries.length} files`);
