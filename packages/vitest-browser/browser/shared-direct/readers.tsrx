import { computed, state } from '@markless/core';
import { desk, theme, theme as tint } from './theme.tsrx';
import { look } from './index.ts';

export function Reader() @{
	<p data-reader>{look.name}</p>
}

export function PartsReader() @{
	const { name, loud: shout } = look();
	const whole = look();
	const { name: again } = whole;
	const heard = whole.loud;
	const both = computed(() => again + heard);
	const { name: direct } = theme();
	const { loud: renamed } = tint();

	<p data-parts-reader title={name}>{name} {shout} {again + '?' + heard} {both} {direct} {renamed}</p>
}

export function LoudReader() @{
	const shout = computed(() => look.loud + '!');

	<p data-loud>{shout}</p>
}

export function ArmReader() @{
	let open = state(true);

	<div>
		@if (open) {
			<p data-arm-reader>{look.name}</p>
		}
		<button type="button" data-close onClick={() => (open = !open)}>Close</button>
	</div>
}

export function RowReader() @{
	<ul>
		@for (const mark of look.marks; key mark) {
			<li data-mark-row>{mark} {look.name}</li>
		}
	</ul>
}

export function DeskReader() @{
	<p data-desk-reader>{desk.name}</p>
}

export function Seeder({ start }: { start: string }) @{
	look.name = start;

	<p data-seeded>{look.name}</p>
}
