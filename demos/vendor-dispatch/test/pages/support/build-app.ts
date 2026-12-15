import { execFile } from 'node:child_process';
import { resolve } from 'node:path';
import { promisify } from 'node:util';

const appRoot = resolve(import.meta.dirname, '../../..');

export default async function buildApp() {
	await promisify(execFile)('pnpm', ['run', 'build'], { cwd: appRoot });
}
