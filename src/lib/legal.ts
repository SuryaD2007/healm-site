// Guards the legal pages in the built site: fixed addresses, safety lines, canonical links.
import { extractPage } from './words.ts';

const NEEDS: Record<string, string[][]> = {
  'privacy.html': [['not diagnosis or treatment', 'does not diagnose, treat, or prescribe'], ['911']],
  'terms.html': [['not diagnosis or treatment', 'does not diagnose, treat, or prescribe'], ['911'], ['988']],
  'support.html': [['988']],
};

export function checkLegal(pages: Map<string, string>): string[] {
  const problems: string[] = [];
  for (const [file, groups] of Object.entries(NEEDS)) {
    const html = pages.get(file);
    if (html === undefined) {
      problems.push(`${file}: missing from the top level of dist/`);
      continue;
    }
    const text = extractPage(html).text.toLowerCase();
    for (const options of groups) {
      if (!options.some((o) => text.includes(o.toLowerCase()))) {
        problems.push(`${file}: missing safety line: ${options.join(' or ')}`);
      }
    }
    const links = [...html.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((t) => /rel=["']?canonical/i.test(t));
    const hrefs = links.map((t) => /href=["']?([^"'\s>]+)/i.exec(t)?.[1] ?? '');
    if (!hrefs.some((h) => h.endsWith(`/${file}`))) {
      problems.push(`${file}: canonical link must end in ${file}`);
    }
  }
  return problems;
}
