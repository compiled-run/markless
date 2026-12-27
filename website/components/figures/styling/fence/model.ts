// The two values the figure keeps (the sun's height as --sky, and whether the sprinkler runs) and the sentence spoken after each change.
import type { P } from '../../ink/ink.ts';

/** Where the sun sits at noon and just above the hedge, in design units. */
export const SUN_FROM: P = [560, 44];
export const SUN_TO: P = [632, 102];
export const SKY_STEP = 0.1;

export const clampSky = (sky: number) => Math.round(Math.min(1, Math.max(0, sky)) * 100) / 100;

/** The sky after the pointer moved by (dx, dy) in design units from where a drag on the sun began. */
export function dragged(start: number, dx: number, dy: number): number {
	const ax = SUN_TO[0] - SUN_FROM[0];
	const ay = SUN_TO[1] - SUN_FROM[1];
	return clampSky(start + (dx * ax + dy * ay) / (ax * ax + ay * ay));
}

export const shownSky = (sky: number) => sky.toFixed(2);

export function describeSky(sky: number): string {
	if (sky >= 0.7) return 'The sun is low. Both lawns turn orange, the one next door too.';
	if (sky >= 0.3) return 'The sun is going down. Both lawns warm up together.';
	return 'The sun is high. Both lawns are their daytime green.';
}

export function describeSprinkler(isOn: boolean): string {
	if (isOn) return 'The sprinkler is on. Your lawn is wet up to the fence, and the lawn next door stays dry.';
	return 'The sprinkler is off. Your lawn dries out.';
}
