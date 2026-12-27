import { state } from '@markless/core';
import { cleanupOnly, nothing, plain, row, tracked, updateOnly } from './behaviors.ts';

function Picker({ onPick }: { readonly onPick: (color: string) => void }) @{
	<button type="button" data-other onClick={() => onPick('purple')}>
		purple
	</button>
}

export default function AttachUpdatePage() @{
	let color = state('red');
	let size = state(1);
	let shown = state(true);
	let items = state(['a', 'b']);

	<main>
		<p data-text>{`${color}-${size}`}</p>
		<button type="button" data-next onClick={() => (color = color === 'red' ? 'blue' : 'red')}>
			next
		</button>
		<button
			type="button"
			data-both
			onClick={() => {
				color = 'green';
				size = size + 1;
			}}
		>
			both
		</button>
		<Picker onPick={(picked) => (color = picked)} />
		<button type="button" data-toggle onClick={() => (shown = !shown)}>
			toggle
		</button>
		<button type="button" data-drop onClick={() => (items = items.slice(1))}>
			drop
		</button>
		@if (shown) {
			<canvas data-tracked attach={tracked(color, size)} onVisible={() => {}} />
		}
		<div data-plain attach={plain(color)} onVisible={() => {}} />
		<div data-nothing attach={nothing(color)} onVisible={() => {}} />
		<div data-update-only attach={updateOnly(color)} onVisible={() => {}} />
		<div data-cleanup-only attach={cleanupOnly(color)} onVisible={() => {}} />
		<ul>
			@for (const item of items; key item) {
				<li attach={row(item, color)} onVisible={() => {}}>{item}</li>
			}
		</ul>
	</main>
}
