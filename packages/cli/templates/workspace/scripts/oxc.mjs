import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

// In a workspace `vp` finds only the workspace's oxlint and oxfmt, which skip .tsui. This runs the app's own.
const [tool, ...args] = process.argv.slice(2);
const require = createRequire(import.meta.url);
const bin = join(dirname(require.resolve(`${tool}/package.json`)), 'bin', tool);
// With this set, both read their settings from vite.config.ts, as they do under `vp`.
const env = { ...process.env, VP_VERSION: require('vite-plus/package.json').version };
process.exit(spawnSync(process.execPath, [bin, ...args], { env, stdio: 'inherit' }).status ?? 1);
