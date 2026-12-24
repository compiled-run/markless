// Runs the fixture builds it reads from stdin, one JSON line each, and answers each with a JSON line on fd 3.
import { writeSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { runFixtureBuild } from './fixture-build-run.ts';
import type { BuilderAnswer, BuilderRequest } from './fixture-build-pool.ts';

const answer = (line: BuilderAnswer) => writeSync(3, `${JSON.stringify(line)}\n`);
const requests = createInterface({ input: process.stdin });
requests.on('line', async (line) => {
	const { build, env } = JSON.parse(line) as BuilderRequest;
	Object.assign(process.env, env);
	const failed = await runFixtureBuild(build);
	answer({ failed, rssMb: Math.round(process.memoryUsage().rss / 2 ** 20) });
	if (failed) process.exit(1);
});
// The pool ends stdin to retire this process; a pool that died ends it too.
requests.on('close', () => process.exit(0));
