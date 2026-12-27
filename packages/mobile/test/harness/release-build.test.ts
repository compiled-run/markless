import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, beforeEach, describe, expect, test, vi } from 'vitest';

const scratch = mkdtempSync(join(tmpdir(), 'release-build-'));
const dragon = join(scratch, 'dragon');
const commands: Array<{ command: string; args: ReadonlyArray<string> }> = [];

vi.mock('../../src/harness/exec.ts', () => ({
	exec: async (command: string, args: ReadonlyArray<string>) => {
		commands.push({ command, args });
		if (args.includes('--show-sdk-path')) return { code: 0, stdout: '/sdk\n', stderr: '' };
		if (command === 'swift')
			return {
				code: 0,
				stdout: JSON.stringify({
					targets: [
						{ name: 'Core', path: 'Sources/Core', sources: ['Core.swift'], type: 'library' },
						{
							name: 'Mobile',
							path: 'Sources/Mobile',
							sources: ['Mobile.swift'],
							type: 'library',
							target_dependencies: ['Core'],
						},
					],
				}),
				stderr: '',
			};
		return { code: 0, stdout: '', stderr: '' };
	},
}));
vi.mock('../../src/style/export.ts', () => ({ dragonDir: () => dragon, assertDragonPin: () => {} }));

const { buildIosShell } = await import('../../src/harness/ios/ios.ts');

const write = (path: string, text = '') => {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, text);
};
const swiftGenerated = join(dragon, 'packages/layout/generated/swift/Sources');
write(join(swiftGenerated, 'DragonLayout/Box.swift'));
write(join(swiftGenerated, 'DragonLayoutHarness/Harness.swift'));
write(join(swiftGenerated, 'DragonLayoutHarness/Host.swift'));
const iosHost = join(scratch, 'ios');
write(join(iosHost, 'Sources/Core/Core.swift'));
write(join(iosHost, 'Sources/Mobile/Mobile.swift'));
write(join(iosHost, 'DragonPlan/DragonPlan.swift'));
write(join(scratch, 'ios-shell/Shell.swift'));
process.env.MARKLESS_PROOF_CACHE = join(scratch, 'cache');
afterAll(() => rmSync(scratch, { recursive: true, force: true }));
beforeEach(() => {
	commands.length = 0;
});

describe('the iOS app is built as a release ships it', () => {
	test('every module and the shell are optimised, and only Dragon’s engine drops exclusivity checks and offers its bodies to other modules', async () => {
		await buildIosShell(iosHost, join(scratch, 'ios-shell'));
		const swiftc = commands.filter((run) => run.args.includes('swiftc'));
		const module = (run: (typeof swiftc)[number]) =>
			run.args.includes('-module-name') ? run.args[run.args.indexOf('-module-name') + 1] : 'shell';
		expect(swiftc.map(module)).toEqual(['DragonLayout', 'DragonPlan', 'Core', 'Mobile', 'shell']);
		for (const run of swiftc) expect(run.args, module(run)).toContain('-O');
		expect(
			swiftc.filter((run) => run.args.includes('-enforce-exclusivity=unchecked')).map(module),
		).toEqual(['DragonLayout']);
		expect(
			swiftc.filter((run) => run.args.includes('-cross-module-optimization')).map(module),
		).toEqual(['DragonLayout']);
	});
});
