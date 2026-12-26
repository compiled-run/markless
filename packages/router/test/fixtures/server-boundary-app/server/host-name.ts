import { hostname } from 'node:os';

(globalThis as { serverHostName?: string }).serverHostName = hostname();
