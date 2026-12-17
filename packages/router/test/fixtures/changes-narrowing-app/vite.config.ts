import { fileURLToPath } from 'node:url';
import { markless } from '@markless/bundler/vite';
import { router } from '@markless/router/vite';
import { sqlFiles } from './sql-tool.ts';

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default {
	plugins: [markless(), router(), sqlFiles({ dir: at('./sql'), database: at('./server/db.ts') })],
};
