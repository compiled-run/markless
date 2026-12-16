// Writes the types of this app's routes, which `vp dev` and `vp build` also write, so `typecheck` sees them on a fresh checkout.
import { promises as fs } from 'node:fs';
import { writeRouteTypes } from '@markless/router/vite/route-types';

await writeRouteTypes(fs, process.cwd());
