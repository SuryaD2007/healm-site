/**
 * Finds docs nobody can reach: every .md file under docs/ (at any depth) whose file name appears in neither CLAUDE.md,
 * README.md nor another doc. Pure, with no file system access: tests/doc-orphans.test.ts reads the files and feeds it
 * samples.
 */
const isDoc = (path: string) => /^docs\/.+\.md$/.test(path);

/** Whether text holds the name as a whole token: "GO_LIVE.md" is not in "NOGO_LIVE.md", "X-GO_LIVE.md" or "GO_LIVE.mdx". */
function names(text: string, name: string): boolean {
  const literal = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?<![\\p{L}\\p{N}_-])${literal}(?![\\p{L}\\p{N}])`, 'u').test(text);
}

/** The orphan docs, sorted. Takes file texts by path from the repo root; a doc naming itself does not count. */
export function orphanDocs(files: ReadonlyMap<string, string>): string[] {
  const sources = [...files].filter(([path]) => path === 'CLAUDE.md' || path === 'README.md' || isDoc(path));
  return [...files.keys()]
    .filter(isDoc)
    .filter((doc) => {
      // The file name alone is enough: a relative path ends in "/" and the file name, so it matches too.
      const name = doc.slice(doc.lastIndexOf('/') + 1);
      return !sources.some(([path, text]) => path !== doc && names(text, name));
    })
    .sort();
}
