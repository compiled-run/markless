import { computed, shared, state } from '@markless/core';
import { heldRead } from '../server/held.ts';

export const session = shared(() => {
	const user = computed(async () => heldRead('user'));
	return { user };
});

export const pane = shared(
	() => {
		const seen = state({ presses: 0 });
		const own = computed(async () => heldRead('pane'));
		return { seen, own };
	},
	{ scope: 'subtree' },
);

export function Pane() @{
	const mine = pane();

	<section>
		<button type="button" data-press onClick={() => mine.seen.presses++}>{mine.seen.presses}</button>
		@try {
			<p data-pane>{mine.own}</p>
		} @pending {
			<p data-pane>wait</p>
		}
	</section>
}

export function Header({ at }: { readonly at: string }) @{
	const me = session();

	@try {
		<p data-header={at}>{at}: {me.user}</p>
	} @pending {
		<p data-header={at}>wait</p>
	}
}

export function Body() @{
	const me = session();
	const stats = computed(async () => heldRead('stats'));

	@try {
		<p data-body>{me.user}, {stats}</p>
	} @pending {
		<p data-body>wait</p>
	}
}

export const loaded = shared(
	() => {
		const own = computed(async () => heldRead('loaded'));
		return { own };
	},
	{ scope: 'subtree' },
);

export function Loaded() @{
	const mine = loaded();

	@try {
		<p data-loaded>{mine.own}</p>
	} @pending {
		<p data-loaded>wait</p>
	}
}
