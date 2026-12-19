// The contact sheet scripts/screens.mjs writes to reports/homepage-v4/index.html (homepage v4, Task 12): every section
// in the page order, phone beside desktop, and under each one the skills used to build and check it, the gates it
// passed, and any image that could look AI-made. Pure: it takes the run's data and returns the page, so
// tests/screens.test.ts can check it without a browser. The page loads only the files beside it.

/** NN-<id>.png, or NN-<id>-<part>.png for the second and later slices of a tall section. */
export function shotName(n, id, part) {
  return `${String(n).padStart(2, '0')}-${id}${part ? `-${part}` : ''}.png`;
}

const escape = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const shots = (files, alt) =>
  files.map((f, i) => `<a href="${escape(f)}"><img src="${escape(f)}" alt="${escape(alt)}${files.length > 1 ? `, part ${i + 1}` : ''}" loading="lazy"></a>`).join('');

const pair = (phone, desktop, alt) => `<div class="pair">
      <figure class="phone"><figcaption>Phone, 390 x 844</figcaption>${shots(phone, `${alt}, phone`)}</figure>
      <figure class="desktop"><figcaption>Desktop, 1440 x 900</figcaption>${shots(desktop, `${alt}, desktop`)}</figure>
    </div>`;

const list = (items, empty) => (items.length ? `<ul>${items.map((i) => `<li>${escape(i)}</li>`).join('')}</ul>` : `<p>${escape(empty)}</p>`);

function sectionBlock(s) {
  const pins = s.pins
    ? `<div class="more" data-pins>
      <h3>Pinned: three scroll points (${escape(s.pins.points.join(', '))})</h3>
      ${s.pins.phone.map((p, i) => pair([p], [s.pins.desktop[i]].filter(Boolean), `${s.name}, ${s.pins.points[i] ?? `point ${i + 1}`}`)).join('\n      ')}
    </div>`
    : '';
  const moments = (s.moments ?? [])
    .map(
      (m) => `<div class="more" data-moments>
      <h3>${escape(m.title)}</h3>
      ${m.items.map((it) => `<h4>${escape(it.label)}</h4>${pair(it.phone ? [it.phone] : [], it.desktop ? [it.desktop] : [], `${s.name}, ${it.label}`)}`).join('\n      ')}
    </div>`,
    )
    .join('\n');
  const skills = s.skills;
  const flags = s.flags.length
    ? `<ul>${s.flags.map((f) => `<li><a href="${escape(f.file)}">${escape(f.file)}</a>: ${escape(f.why)}</li>`).join('')}</ul>`
    : '<p>None flagged.</p>';
  return `<section id="${escape(s.id)}">
    <h2>${String(s.n).padStart(2, '0')} ${escape(s.name)} <code>${escape(s.id)}</code></h2>
    ${pair(s.phone, s.desktop, s.name)}
    ${pins}
    ${moments}
    <div class="notes">
      <div><h3>Skills used to build it</h3>${list(skills.build, 'None recorded.')}</div>
      <div><h3>Skills used to check it</h3>${list(skills.check, 'None recorded.')}</div>
      <div><h3>Gates passed</h3>${list(s.gates, 'None recorded.')}</div>
      <div><h3>Possibly AI-looking images</h3>${flags}</div>
    </div>
    <p class="source">${skills.confirmed ? 'Skills confirmed from' : 'Skills not confirmed: read from'} ${escape(skills.source)}.</p>
  </section>`;
}

function framesTable(frames) {
  if (!frames?.sections?.length) return '';
  const rows = frames.sections
    .map((r) => `<tr><td>${escape(r.id)}</td><td>${r.ms} ms</td><td>${r.frames}</td><td>${r.dropped} (${r.droppedPercent}%)</td><td>${r.longest} ms</td><td>${r.pass ? 'pass' : 'fail'}</td></tr>`)
    .join('');
  return `<section id="frames">
    <h2>Frame check</h2>
    <p>${escape(frames.summary ?? '')}</p>
    <table><thead><tr><th>Section</th><th>On screen</th><th>Frames</th><th>Dropped</th><th>Longest task</th><th>Result</th></tr></thead><tbody>${rows}</tbody></table>
  </section>`;
}

export function contactSheet(data) {
  const full = data.full
    .map((f) => `<h3>${escape(f.label)}</h3>${pair([f.phone], [f.desktop], `The whole page, ${f.label}`)}`)
    .join('\n    ');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${escape(data.title)}: contact sheet</title>
<style>
  :root { color-scheme: dark; --ink: #e8efee; --muted: #9fb2b0; --line: #24393c; --ground: #0d1f22; }
  body { margin: 0; padding: 32px; background: var(--ground); color: var(--ink); font: 15px/1.5 -apple-system, system-ui, sans-serif; }
  h1, h2 { font-weight: 500; }
  h2 { margin: 0 0 16px; font-size: 22px; }
  h3 { margin: 16px 0 8px; font-size: 15px; font-weight: 600; }
  h4 { margin: 8px 0; font-size: 14px; font-weight: 500; color: var(--muted); }
  code { color: var(--muted); font-size: 13px; }
  section { border-top: 1px solid var(--line); padding: 32px 0; }
  .pair { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 3.7fr); gap: 24px; align-items: start; }
  figure { margin: 0; display: grid; gap: 8px; }
  figcaption, .source, nav { color: var(--muted); font-size: 13px; }
  img { display: block; width: 100%; height: auto; border: 1px solid var(--line); border-radius: 8px; }
  .notes { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 16px; margin-top: 16px; }
  .notes ul { margin: 0; padding-left: 18px; }
  .notes p { margin: 0; color: var(--muted); }
  table { border-collapse: collapse; font-variant-numeric: tabular-nums; }
  td, th { border-bottom: 1px solid var(--line); padding: 6px 12px; text-align: left; font-weight: 400; }
  nav a { color: var(--ink); margin-right: 12px; }
  a { color: var(--ink); }
</style>
</head>
<body>
  <h1>${escape(data.title)}: every section, phone beside desktop</h1>
  <p>Generated ${escape(data.generated)} from the local build, headless Chrome with software WebGL. Phone 390 x 844, desktop 1440 x 900.</p>
  ${data.notes.length ? `<div class="notes-top"><h3>Notes</h3>${list(data.notes, '')}</div>` : ''}
  <nav>${data.sections.map((s) => `<a href="#${escape(s.id)}">${String(s.n).padStart(2, '0')} ${escape(s.id)}</a>`).join('')}<a href="#full">Whole page</a></nav>
  ${data.sections.map(sectionBlock).join('\n  ')}
  <section id="full">
    <h2>The whole page</h2>
    ${full}
  </section>
  ${framesTable(data.frames)}
</body>
</html>
`;
}
