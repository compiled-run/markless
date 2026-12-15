import { expect, test } from 'vitest';
import { devNitroState, transitionDevApp, type DevAppState } from '../src/vite/nitro-dev-close.ts';

const environment = { hot: { on() {}, off() {}, send() {} } };
const states: Record<DevAppState['phase'], DevAppState> = {
	'not-started': { phase: 'not-started' },
	running: { phase: 'running', environment },
	closing: { phase: 'closing', closed: Promise.resolve() },
	closed: { phase: 'closed' },
};
const allowed = [
	'not-started>running',
	'not-started>closing',
	'running>running',
	'running>closing',
	'closing>closed',
];

test('the dev app moves only along its lifecycle', () => {
	for (const from of Object.values(states))
		for (const to of Object.values(states)) {
			const state = devNitroState();
			state.app = from;
			const move = () => transitionDevApp(state, to);
			if (allowed.includes(`${from.phase}>${to.phase}`)) {
				move();
				expect(state.app).toBe(to);
			} else expect(move).toThrow(`${from.phase} -> ${to.phase}`);
		}
});
