import { state } from '@markless/core';
import { drawHtml, marker } from './draw.ts';

const drawItems = drawHtml((items: string[], extra: string) =>
	items.map((item) => `<span data-item="${item}">${item}</span>`).join('') + (extra ? `<em data-extra>${extra}</em>` : ''),
);

const markReady = marker('ready');

const stamp = (element: HTMLElement) => {
	element.dataset.stamped = 'yes';
};

export function Picker() @{
	let items = state<string[]>(['a']);
	let extra = state('');
	let picked = state('');
	<div>
		<button data-add attach={stamp} onClick={() => {
			items = [...items, 'b'];
			extra = 'more';
		}}>add</button>
		<div data-list attach={drawItems(items, extra)} onClick={(event) => (picked = (event.target as HTMLElement).textContent ?? '')}></div>
		<p data-picked attach={markReady}>{picked}</p>
	</div>
}
