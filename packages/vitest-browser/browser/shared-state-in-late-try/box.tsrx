import { shared, state, type Children } from '@markless/core';

const boxState = shared(
	() => {
		const box = state({ open: false });
		return { ...box, close() { box.open = false; } };
	},
	{ scope: 'subtree' },
);

function Root({ open = false, children }: { readonly open?: boolean; readonly children?: Children }) @{
	const box = boxState();
	box.open = open;
	<div data-root hidden={box.open !== true}>{children}</div>
}

function Part() @{
	const box = boxState();
	<p><b hidden={box.open !== true}>part</b><button data-close onClick={() => box.close()}>close</button></p>
}

export function Box({ name }: { readonly name: string }) @{
	let open = state(false);
	<section data-box={name}>
		<button data-toggle onClick={() => (open = !open)}>toggle</button>
		<Root open={open}><Part /></Root>
	</section>
}
