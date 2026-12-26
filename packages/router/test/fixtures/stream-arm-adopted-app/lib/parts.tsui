import { computed, shared, state } from '@markless/core';
import { heldRead } from '../server/held.ts';

export const whole = shared(
	() => {
		const seen = state({ presses: 0 });
		const own = computed(async () => heldRead('parts'));
		return { seen, own };
	},
	{ scope: 'subtree' },
);

function WholePart() @{
	const mine = whole();

	@try {
		<i data-whole>{mine.own}</i>
	} @pending {
		<i data-whole>wait</i>
	}
}

export function Whole() @{
	const mine = whole();

	<section>
		<button type="button" onClick={() => mine.seen.presses++}>{mine.seen.presses}</button>
		@try {
			<b data-whole>{mine.own}</b>
		} @pending {
			<b data-whole>wait</b>
		}
		<WholePart />
	</section>
}

export const frame = shared(
	() => {
		const seen = state({ presses: 0 });
		const own = computed(async () => heldRead('parts'));
		return { seen, own };
	},
	{ scope: 'subtree' },
);

export function Frame({ children }: { readonly children?: unknown }) @{
	const mine = frame();

	<section>
		<button type="button" onClick={() => mine.seen.presses++}>{mine.seen.presses}</button>
		{children}
	</section>
}

export function FramePart({ of }: { readonly of: string }) @{
	const mine = frame();

	@try {
		<p data-frame={of}>{mine.own}</p>
	} @pending {
		<p data-frame={of}>wait</p>
	}
}
