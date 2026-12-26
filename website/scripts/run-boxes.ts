// Every website box, or with --shard=sounds|pages one half: CI runs each half on a runner of its own.
import { execFileSync, spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';

// The pnpm bin shim, not the CLI file: its NODE_PATH lets workspace sources resolve their dependencies.
const cli = 'witness';
const { shard } = parseArgs({ options: { shard: { type: 'string' } } }).values;
if (shard && shard !== 'sounds' && shard !== 'pages') throw new Error(`--shard is sounds or pages, not ${shard}`);

type Listed = { readonly file: string; readonly tags: readonly string[] };
const { boxes } = JSON.parse(execFileSync(cli, ['list', '--json'], { encoding: 'utf8' })) as {
	readonly boxes: readonly Listed[];
};
const chosen = boxes.filter((box) => !shard || box.tags.includes('sounds') === (shard === 'sounds'));
if (chosen.length === 0) throw new Error(`no website box to run${shard ? ` in --shard=${shard}` : ''}`);

// A build keeps Rolldown's native memory until its process exits, so each box gets a process of its own.
const failed = chosen.filter((box) => spawnSync(cli, ['run', box.file], { stdio: 'inherit' }).status !== 0);
console.log(`${chosen.length - failed.length} of ${chosen.length} website boxes passed`);
for (const box of failed) console.log(`failed: ${box.file}`);
process.exit(failed.length === 0 ? 0 : 1);
