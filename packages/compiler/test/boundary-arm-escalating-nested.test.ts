import { expect, test } from 'vitest';
import { compileTsrxModule } from '../src/index.ts';

// An @if holding a component, nested in a plain @if in a @try arm: the handler beside it is the boundary's to wire.
test('a handler in the other arm of a nested @if that holds a component keeps its record', async () => {
	const result = await compileTsrxModule({
		filename: 'src/Gallery.tsrx',
		symbols: [],
		source: `
import { computed, state } from '@markless/core';

function Frame() @{
	<figure>frame</figure>
}

export function Gallery() @{
	const photo = computed(async () => ({ key: null as string | null }));
	let uploads = state(0);
	<section>
		@try {
			<div>
				@if (photo) {
					@if (photo.key) {
						<Frame />
					} @else {
						<button data-upload onClick={() => uploads++}>Upload</button>
					}
				}
				<small>{uploads}</small>
			</div>
		} @pending {
			<p>Wait</p>
		}
	</section>
}`,
	});
	const [boundary] = result.protocolView.asyncBoundaries;
	const [tried] = boundary!.armRecords as ReadonlyArray<{
		readonly events: ReadonlyArray<{
			readonly eventName: string;
			readonly symbolIds: ReadonlyArray<string>;
		}>;
	}>;
	expect(tried!.events.map((event) => event.eventName)).toEqual(['click']);
	expect(tried!.events[0]!.symbolIds).toHaveLength(1);
});
