import type { PageSound, PageSounds } from './types.ts';

// A tool's panel: every 15° notch of a slider ticks, Wireframe clicks on and off; the checkbox itself stays quiet so the switch is heard once. Turning the house by dragging is silent: no real object turns.
const fx = (name: string) => `build-shared-debug-${name}`;

export const DEBUG_PANEL: PageSound[] = [
	{ control: '.debug-scene .panel input[type="range"]', fx: fx('detent'), take: 'a', volume: 0.5, steps: true, check: { keys: { on: '.debug-scene .panel input[type="range"]', press: ['ArrowRight'] } } },
	{ control: '.debug-scene .panel input[type="checkbox"]', silent: true },
	{ control: '.debug-scene[data-wireframe="true"]', fx: fx('wire-on'), take: 'a', when: { attribute: 'data-wireframe' }, check: { driver: 'wireframe-on' } },
	{ control: '.debug-scene:not([data-wireframe])', fx: fx('wire-off'), take: 'a', when: { attribute: 'data-wireframe', replaced: true }, check: { driver: 'wireframe-off' } },
];

export default { page: '/_shared-space-debug', sounds: DEBUG_PANEL } satisfies PageSounds;
