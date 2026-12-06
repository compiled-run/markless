// Compiles agent-chat for phones exactly as it is, with the yardstick apps' build call, and counts refusals by cause.
import { writeFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { appsDir, measureApp } from '../../../packages/mobile/apps/measure.ts';

const app = resolve(import.meta.dirname, '..');
const started = Date.now();
const screens = await measureApp(relative(appsDir, app));
const seconds = ((Date.now() - started) / 1000).toFixed(1);
const byCode = new Map<string, number>();
const byMessage = new Map<string, number>();
const byFile = new Map<string, number>();
for (const screen of screens) {
	for (const refusal of screen.refusals) {
		byCode.set(refusal.code, (byCode.get(refusal.code) ?? 0) + 1);
		const cause = refusal.message.split('\n')[0]!.replace(refusal.file ?? '\u0000', '<file>');
		byMessage.set(cause, (byMessage.get(cause) ?? 0) + 1);
		byFile.set(refusal.file ?? '(none)', (byFile.get(refusal.file ?? '(none)') ?? 0) + 1);
	}
}
const sorted = (map: Map<string, number>) => [...map].sort((a, b) => b[1] - a[1]);
const report = {
	seconds,
	screens: screens.map((screen) => ({ page: screen.page, builds: screen.builds, refusals: screen.refusals.length })),
	byCode: sorted(byCode),
	byCause: sorted(byMessage),
	byFile: sorted(byFile),
	refusals: screens.flatMap((screen) => screen.refusals.map((refusal) => ({ page: screen.page, ...refusal }))),
};
const out = process.argv[2];
if (out) writeFileSync(out, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ seconds, screens: report.screens, byCode: report.byCode }, null, 1));
