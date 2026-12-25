// Prints which go-live settings (docs/GO_LIVE.md) in src/lib/site.ts are still unset. A readout: always exits 0.
import { goLiveStatus, formatRow } from '../src/lib/go-live-status.ts';
import { site, waitlistReady } from '../src/lib/site.ts';

for (const r of goLiveStatus(site, waitlistReady)) console.log(formatRow(r));
process.exit(0);
