import { element, shared, state } from '@markless/core';

export const boxState = shared(
	() => {
		const box = state({ open: false });
		const surfaceEl = element<HTMLDivElement | undefined>();
		return { ...box, surfaceEl };
	},
	{ scope: 'subtree' },
);

function seen(surface: HTMLElement | undefined): string {
	return surface === undefined ? 'missing' : (surface.getAttribute('data-surface') ?? 'other');
}

export function BoxRoot({ children }) @{
	const box = boxState();

	<div data-box-open={box.open}>{children}</div>
}

export function BoxSurface({ children }) @{
	const box = boxState();

	<div el={box.surfaceEl} data-surface="sheet">{children}</div>
}

export function BoxReader({ id }: { readonly id: string }) @{
	const box = boxState();

	<div
		data-ticket={id}
		attach={(node) => {
			node.setAttribute('data-attach-saw', seen(box.surfaceEl));
			box.surfaceEl?.setAttribute('data-attached-by', id);
		}}
	>
		<button
			type="button"
			data-press={id}
			onClick={(event) => event.currentTarget.setAttribute('data-press-saw', seen(box.surfaceEl))}
		>
			Read
		</button>
	</div>
}
