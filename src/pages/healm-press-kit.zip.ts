/**
 * The press kit as one zip, made at build time from public/press/ (src/lib/press.ts lists the files), with a
 * README holding the description, the contact and the usage line. Stored, not compressed: src/lib/zip.ts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { zip } from '@/lib/zip';
import { pressDescription, pressFiles, pressUsage } from '@/lib/press';
import { site } from '@/lib/site';

export const prerender = true;

export function GET() {
  const dir = join(process.cwd(), 'public/press');
  const readme = [
    'Healm press kit',
    '',
    pressDescription,
    '',
    `Press questions: ${site.email}`,
    'Founder: Surya, a UT Austin student building Healm solo.',
    '',
    pressUsage,
    '',
  ].join('\n');
  const entries = [
    { name: 'healm-press-kit/README.txt', data: new TextEncoder().encode(readme) },
    ...pressFiles().map(([from, name]) => ({ name, data: new Uint8Array(readFileSync(join(dir, from))) })),
  ];
  return new Response(zip(entries), {
    headers: { 'Content-Type': 'application/zip' },
  });
}
