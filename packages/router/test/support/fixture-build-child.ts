import { writeSync } from 'node:fs';
import type { FixtureBuild } from './fixture-build-types.ts';
import { runFixtureBuild } from './fixture-build-run.ts';

const failed = await runFixtureBuild(JSON.parse(process.argv[2]!) as FixtureBuild);
if (failed) {
	// fd 3 is the parent's report pipe: the build's own messages, apart from anything it logged.
	writeSync(3, JSON.stringify(failed));
	process.exit(1);
}
