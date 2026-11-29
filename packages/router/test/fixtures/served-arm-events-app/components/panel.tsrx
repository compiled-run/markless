import { computed, state } from '@markless/core';
import Presser from './presser.tsrx';

export default function Panel({ open, child }: { readonly open: boolean; readonly child: boolean }) @{
	const data = computed(async () => ({ title: 'Kody' }));
	let presses = state(0);
	<section>
		@try {
			<div>
				<p>{data.title}</p>
				@if (open) {
					@if (child) {
						<Presser />
					} @else {
						<span>
							<button type="button" data-press onClick={() => presses++}>Delete</button>
							<span data-presses>{presses}</span>
						</span>
					}
				}
			</div>
		} @pending {
			<p>Loading</p>
		}
	</section>
}
