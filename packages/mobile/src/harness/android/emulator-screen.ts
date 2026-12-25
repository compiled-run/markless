/** Reading an Android emulator's screen and boot state from adb shell output, apart from the harness that drives it. */

/** The window holding input focus in `dumpsys window displays` output, or undefined while none does. */
export function focusedWindowIn(windows: string): string | undefined {
	const line = windows.split('\n').find((text) => text.trim().startsWith('mCurrentFocus='));
	const focus = line?.trim().slice('mCurrentFocus='.length);
	return focus && focus !== 'null' ? focus : undefined;
}

/** The centre of a not-responding dialog's "Wait" button in a uiautomator screen dump. */
export function waitButtonIn(
	screen: string,
): { readonly x: number; readonly y: number } | undefined {
	const node = screen
		.split('<node ')
		.find((text) => text.includes('resource-id="android:id/aerr_wait"'));
	const bounds = node?.split('bounds="')[1]?.split('"')[0];
	const corners = bounds
		?.match(/^\[(\d+),(\d+)\]\[(\d+),(\d+)\]$/)
		?.slice(1)
		.map(Number);
	if (!corners) return undefined;
	const [left, top, right, bottom] = corners as [number, number, number, number];
	return { x: Math.round((left + right) / 2), y: Math.round((top + bottom) / 2) };
}

/** The device files of the detached broadcast-idle wait: its output, then its exit code once it ends. */
export const BROADCAST_IDLE_FILES = {
	log: '/data/local/tmp/markless-broadcast-idle.log',
	code: '/data/local/tmp/markless-broadcast-idle.code',
} as const;

/**
 * The adb shell command that starts `am wait-for-broadcast-idle` in its own session and returns. Run attached, a dropped adb
 * connection on a still-saturated guest ended the wait itself ("Failure calling service activity: Broken pipe (32)", exit 224).
 */
export function detachedBroadcastIdle(): string {
	const { log, code } = BROADCAST_IDLE_FILES;
	return `rm -f ${log} ${code}; setsid sh -c 'am wait-for-broadcast-idle > ${log} 2>&1; echo $? > ${code}' < /dev/null > /dev/null 2>&1 &`;
}

/** The wait's exit code from a `cat` of its code file, or undefined while it runs: no file yet, or a poll whose connection dropped. */
export function broadcastIdleExit(poll: { readonly code: number; readonly stdout: string }): number | undefined {
	const text = poll.stdout.trim();
	if (poll.code !== 0 || !/^\d+$/.test(text)) return undefined;
	return Number(text);
}
