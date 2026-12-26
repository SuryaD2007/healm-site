// Prints which go-live settings (docs/GO_LIVE.md) in src/lib/site.ts are still unset. With no flag: always exits 0.
// `--require waitlist` or `--require testflight` prints the same lines and exits 1 while that switch is not ready.
// Any other arguments: one usage line, exit 2.
import { goLiveStatus, formatRow, requiredMissing } from '../src/lib/go-live-status.ts';
import { site, waitlistReady } from '../src/lib/site.ts';

const [flag, group, ...extra] = process.argv.slice(2);
const rows = goLiveStatus(site, waitlistReady);
const missing = flag === undefined ? [] : flag === '--require' && !extra.length ? requiredMissing(rows, group) : null;

if (!missing) {
  console.error('Usage: node scripts/go-live-status.mjs [--require waitlist|testflight]');
  process.exit(2);
}
for (const r of rows) console.log(formatRow(r));
process.exit(missing.length ? 1 : 0);
