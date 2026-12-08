import { exec, ExecTimeout, type ExecOptions, type ExecResult } from './exec.ts';

/** How long one simctl call may take: a stuck simulator never answers `simctl ui … appearance` (measured hung for hours). */
export const SIMCTL_TIMEOUT_MS = 60_000;

/** A simctl call the simulator did not answer in time: the simulator is stuck, and the phone is restarted. */
export class SimulatorStuck extends Error {}

/** `xcrun simctl <args>`, killed and refused by name when it does not end within `timeoutMs`. */
export async function simctl(
	args: ReadonlyArray<string>,
	options: ExecOptions = {},
): Promise<ExecResult> {
	const timeoutMs = options.timeoutMs ?? SIMCTL_TIMEOUT_MS;
	try {
		return await exec('xcrun', ['simctl', ...args], { ...options, timeoutMs });
	} catch (error) {
		if (error instanceof ExecTimeout)
			throw new SimulatorStuck(
				`simctl ${args.join(' ')} did not answer in ${timeoutMs / 1000} s: the simulator is stuck`,
			);
		throw error;
	}
}

/** The on-screen keyboard shows though DeviceHub attaches a hardware keyboard: off for its later connections, not minimised for one made. */
export async function showOnScreenKeyboard(udid: string): Promise<void> {
	await exec('defaults', [
		'write',
		'com.apple.dt.Devices',
		'alwaysSimulateHardwareKeyboard',
		'-bool',
		'false',
	]);
	await simctl([
		'spawn',
		udid,
		'defaults',
		'write',
		'com.apple.keyboard.preferences',
		'AutomaticMinimizationEnabled',
		'-bool',
		'false',
	]);
}

/** Whether the simulator reads Booted and answers a read of its appearance in time: a stuck one reads Booted and never answers. */
export async function simulatorAnswers(
	udid: string,
	timeoutMs = SIMCTL_TIMEOUT_MS,
): Promise<boolean> {
	try {
		const listed = await simctl(['list', 'devices', '--json'], {
			allowFailure: true,
			timeoutMs,
		});
		if (listed.code !== 0) return false;
		const devices = Object.values(
			(
				JSON.parse(listed.stdout) as {
					devices: Record<string, Array<{ udid: string; state: string }>>;
				}
			).devices,
		).flat();
		if (!devices.some((device) => device.udid === udid && device.state === 'Booted'))
			return false;
		return (
			(await simctl(['ui', udid, 'appearance'], { allowFailure: true, timeoutMs })).code === 0
		);
	} catch {
		return false;
	}
}

/** How long a simulator may stay booted before the runner restarts it between chunks. After about three days up, each
 * synthesized tap took 0.6 to 1.3 s instead of 0.33 s, so Maestro's double tap (two separate taps) fell outside UIKit's
 * double-tap window and u32-double-tap failed on both runner simulators; a fresh boot of the same simulator image passed
 * (mini-1, 2026-12-07). */
export const SIMULATOR_FRESH_SECONDS = 24 * 60 * 60;

/** Whether a simulator booted this many seconds ago (undefined: not booted) restarts before its next chunk. */
export const simulatorStale = (bootedSeconds: number | undefined): boolean =>
	bootedSeconds !== undefined && bootedSeconds > SIMULATOR_FRESH_SECONDS;

/** `ps` elapsed time (`[[dd-]hh:]mm:ss`) in seconds. */
export function elapsedSeconds(etime: string): number {
	const [days, clock] = etime.includes('-') ? etime.split('-') : ['0', etime];
	return (
		clock!.split(':').reduce((total, part) => total * 60 + Number(part), 0) +
		Number(days) * 24 * 60 * 60
	);
}

/** How long the simulator has been booted, from `ps -ax -o etime=,command=`: its launchd_sim runs from its own device
 * folder and starts with each boot. Undefined when it is not booted. */
export function simulatorBootedSeconds(ps: string, udid: string): number | undefined {
	for (const line of ps.split('\n')) {
		const [etime, ...command] = line.trim().split(/\s+/);
		if (
			command[0]?.endsWith('launchd_sim') &&
			command.some((arg) => arg.includes(`/Devices/${udid}/`))
		)
			return elapsedSeconds(etime!);
	}
	return undefined;
}

/** How long this simulator has been booted, in seconds; undefined when it is not booted. */
export async function simulatorUptime(udid: string): Promise<number | undefined> {
	const ps = await exec('ps', ['-ax', '-o', 'etime=,command='], { allowFailure: true });
	return ps.code === 0 ? simulatorBootedSeconds(ps.stdout, udid) : undefined;
}
