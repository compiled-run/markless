// Every website box, or with --shard=1/4 one part of them: CI runs each part on a runner of its own.
import { execFileSync, spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import { divideBoxes } from './divide-boxes.ts';

// The pnpm bin shim, not the CLI file: its NODE_PATH lets workspace sources resolve their dependencies.
const cli = 'witness';
const { shard = '1/1' } = parseArgs({ options: { shard: { type: 'string' } } }).values;
const [index, count] = shard.split('/').map(Number);
if (!index || !count || index > count) throw new Error(`--shard is a part of a count, such as 1/4, not ${shard}`);

const { boxes } = JSON.parse(execFileSync(cli, ['list', '--json'], { encoding: 'utf8' })) as {
	readonly boxes: readonly { readonly file: string }[];
};
const chosen = divideBoxes(
	boxes.map((box) => box.file),
	count,
)[index - 1]!;
if (chosen.length === 0) throw new Error(`no website box to run in --shard=${shard}`);

// A build keeps Rolldown's native memory until its process exits, so each box gets a process of its own.
const failed = chosen.filter((file) => spawnSync(cli, ['run', file], { stdio: 'inherit' }).status !== 0);
console.log(`${chosen.length - failed.length} of ${chosen.length} website boxes passed`);
for (const file of failed) console.log(`failed: ${file}`);
process.exit(failed.length === 0 ? 0 : 1);
