import { expect, test } from 'vitest';
import { nextWarmupPhase, type WarmupEvent, type WarmupPhase } from '../src/fns/dev-preload.ts';

// Every move the dev warm-up makes, and the ones it must never make.
const ALLOWED: ReadonlyArray<readonly [WarmupPhase, WarmupEvent, WarmupPhase]> = [
	['waiting', 'idle', 'planning'],
	['waiting', 'input', 'held-unplanned'],
	['waiting', 'edited', 'waiting'],
	['planning', 'idle', 'planning'],
	['planning', 'planned', 'preloading'],
	['planning', 'input', 'held-planning'],
	['planning', 'edited', 'planning'],
	['preloading', 'idle', 'preloading'],
	['preloading', 'input', 'held'],
	['preloading', 'edited', 'planning'],
	['held-unplanned', 'idle', 'held-unplanned'],
	['held-unplanned', 'quiet', 'planning'],
	['held-unplanned', 'edited', 'held-unplanned'],
	['held-planning', 'idle', 'held-planning'],
	['held-planning', 'planned', 'held'],
	['held-planning', 'quiet', 'planning'],
	['held-planning', 'edited', 'held-unplanned'],
	['held', 'idle', 'held'],
	['held', 'quiet', 'preloading'],
	['held', 'edited', 'held-unplanned'],
];

const PHASES: readonly WarmupPhase[] = [
	'waiting',
	'planning',
	'preloading',
	'held-unplanned',
	'held-planning',
	'held',
];
const EVENTS: readonly WarmupEvent[] = ['idle', 'planned', 'input', 'quiet', 'edited'];

test.each(ALLOWED)('%s, then %s: %s', (phase, event, next) => {
	expect(nextWarmupPhase(phase, event)).toBe(next);
});

test('any other move throws', () => {
	const allowed = new Set(ALLOWED.map(([phase, event]) => `${phase} ${event}`));
	const others = PHASES.flatMap((phase) => EVENTS.map((event) => [phase, event] as const)).filter(
		([phase, event]) => !allowed.has(`${phase} ${event}`),
	);
	expect(others.length).toBe(10);
	for (const [phase, event] of others) expect(() => nextWarmupPhase(phase, event)).toThrow(event);
});
