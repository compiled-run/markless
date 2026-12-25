import { vi } from 'vitest';
import { fetchedAhead } from './found-defects/loading/fetched-ahead.ts';
import { heldData } from './found-defects/loading/held-data.ts';
import { searchedData } from './found-defects/loading/searched-data.ts';
import { serveFoundDefects } from './found-defects/serve-app.ts';

// Found defects in data that streams in late and pages fetched ahead; app-found-defects.test.ts says where a new case goes.

vi.setConfig({ testTimeout: 60_000 });

serveFoundDefects('markless-found-defects-loading-', [heldData, searchedData, fetchedAhead]);
