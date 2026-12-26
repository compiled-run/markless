// A build process: Rolldown's import adds its own signal handlers, then a client build child blocks and this process ends.
import 'rolldown';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { waitForClientBuildProcess } from '../../../src/vite/separate-client-build.ts';

const ending = process.argv[2]!;
const signalListeners = ending === 'exit' ? 0 : process.listenerCount(ending);
const child = spawn(process.execPath, [join(import.meta.dirname, 'child.ts'), 'blocked'], {
	stdio: ['ignore', 'inherit', 'inherit', 'pipe'],
});
// Never stalled, so only this process's end can take the child.
void waitForClientBuildProcess(child, Infinity);
// The child is blocked from before its first report.
child.stdio[3]!.once('data', () => {
	process.send!({ child: child.pid, signalListeners });
	if (ending === 'exit') process.exit(3);
});
