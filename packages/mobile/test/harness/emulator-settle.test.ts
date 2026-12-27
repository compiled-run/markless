import { describe, expect, it } from 'vitest';
import {
	BROADCAST_IDLE_FILES,
	broadcastIdleExit,
	detachedBroadcastIdle,
	focusedWindowIn,
	waitButtonIn,
} from '../../src/harness/android/emulator-screen.ts';

describe('emulator settling', () => {
	it('reads the focused window from dumpsys, and none while focus is null', () => {
		const dialog = [
			'WINDOW MANAGER DISPLAY CONTENTS (dumpsys window displays)',
			'  Display: mDisplayId=0 rotation=0',
			'  mCurrentFocus=Window{7aacac3 u0 Application Not Responding: com.android.systemui}',
			'  mFocusedApp=ActivityRecord{1 u0 com.google.android.apps.nexuslauncher/.NexusLauncherActivity t2}',
		].join('\n');
		expect(focusedWindowIn(dialog)).toBe(
			'Window{7aacac3 u0 Application Not Responding: com.android.systemui}',
		);
		expect(focusedWindowIn('  mCurrentFocus=null\n')).toBeUndefined();
		expect(focusedWindowIn('')).toBeUndefined();
	});

	it("finds the centre of the dialog's Wait button, and nothing on a screen without one", () => {
		const screen =
			'<hierarchy rotation="0"><node index="0" text="System UI isn\'t responding" resource-id="android:id/alertTitle" bounds="[84,1000][996,1080]" />' +
			'<node index="1" text="Close app" resource-id="android:id/aerr_close" bounds="[84,1120][996,1240]" />' +
			'<node index="2" text="Wait" resource-id="android:id/aerr_wait" bounds="[84,1240][996,1360]" /></hierarchy>';
		expect(waitButtonIn(screen)).toEqual({ x: 540, y: 1300 });
		expect(
			waitButtonIn(
				'<hierarchy rotation="0"><node index="0" bounds="[0,0][1080,2400]" /></hierarchy>',
			),
		).toBeUndefined();
	});

	it('starts the broadcast-idle wait in its own session, writing its exit code where the polls read it', () => {
		const command = detachedBroadcastIdle();
		expect(command.startsWith(`rm -f ${BROADCAST_IDLE_FILES.log} ${BROADCAST_IDLE_FILES.code}; setsid sh -c `)).toBe(true);
		expect(command).toContain(`am wait-for-broadcast-idle > ${BROADCAST_IDLE_FILES.log} 2>&1; echo $? > ${BROADCAST_IDLE_FILES.code}`);
		expect(command.endsWith(' &')).toBe(true);
	});

	it("reads the wait's exit code, and nothing while it runs or the poll's connection dropped", () => {
		expect(broadcastIdleExit({ code: 0, stdout: '0\n' })).toBe(0);
		expect(broadcastIdleExit({ code: 0, stdout: '224\n' })).toBe(224);
		expect(broadcastIdleExit({ code: 1, stdout: '' })).toBeUndefined();
		expect(broadcastIdleExit({ code: 0, stdout: '' })).toBeUndefined();
		expect(broadcastIdleExit({ code: 255, stdout: 'error: device offline' })).toBeUndefined();
	});
});
