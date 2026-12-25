import { state } from '@markless/core';
import { cn } from '../src/cn.ts';
import { Basket, Pick, StarIcon, Tag, type Fruit } from './icons.tsrx';
import { TallyButton, TallyRoot } from './tally.tsrx';

function Counter() @{
	let count = state(0);
	<button type="button" data-count onClick={() => count++}>{count}</button>
}

export function IconPanel({ open, label }: { readonly open: boolean; readonly label: string }) @{
	<section data-panel={`icon-${label}`}>
		@if (open) {
			<StarIcon tone={label} />
		} @else {
			<em>closed</em>
		}
	</section>
}

export function CounterPanel({ open, label }: { readonly open: boolean; readonly label: string }) @{
	<section data-panel={`counter-${label}`}>
		@if (open) {
			<Counter />
		}
	</section>
}

export function ClassRowsPanel({ open, fruits }: { readonly open: boolean; readonly fruits: readonly Fruit[] }) @{
	<section data-panel="class-rows">
		@if (open) {
			<ul>
				@for (const fruit of fruits; key fruit.id) {
					<li class={cn('row', fruit.tone)}>{fruit.name}</li>
				}
			</ul>
		}
	</section>
}

export function TagRowsPanel({ open, fruits }: { readonly open: boolean; readonly fruits: readonly Fruit[] }) @{
	<section data-panel="tag-rows">
		@if (open) {
			<ul>
				@for (const fruit of fruits; key fruit.id) {
					<li><Tag name={fruit.name} /></li>
				}
			</ul>
		}
	</section>
}

export function NestedPanel({ open, deep, label }: { readonly open: boolean; readonly deep: boolean; readonly label: string }) @{
	<section data-panel={`nested-${label}`}>
		@if (open) {
			<div>
				<b>open</b>
				@if (deep) {
					<StarIcon tone={label} />
				}
			</div>
		}
	</section>
}

export function BasketPanel({ open, owner, fruits }: { readonly open: boolean; readonly owner: { readonly name: string }; readonly fruits: readonly Fruit[] }) @{
	<section data-panel="basket">
		@if (open) {
			<Basket owner={owner} fruits={fruits} />
		}
	</section>
}

export function PickPanel({ open, id, onPick }: { readonly open: boolean; readonly id: string; readonly onPick: (id: string) => void }) @{
	<section data-panel={`pick-${id}`}>
		@if (open) {
			<Pick id={id} onPick={onPick} />
		}
	</section>
}

export function TallyPanel({ open, label }: { readonly open: boolean; readonly label: string }) @{
	<section data-panel={`tally-${label}`}>
		@if (open) {
			<TallyRoot><TallyButton /></TallyRoot>
		}
	</section>
}
