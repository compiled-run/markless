import { shared, state } from '@markless/core';

const listState = shared(
	() => {
		const list = state({ names: [] as readonly string[], text: '', note: '' });
		return {
			...list,
			onChange: undefined as ((names: readonly string[]) => void) | undefined,
			remove(name: string) {
				const after = list.names.filter((one) => one !== name);
				list.names = after;
				list.note = `${name} removed`;
				list.onChange?.(after);
			},
		};
	},
	{ scope: 'subtree' },
);

function Root({ names, onChange, children }: {
	readonly names: readonly string[];
	readonly onChange?: (names: readonly string[]) => void;
	readonly children?: unknown;
}) @{
	const list = listState();
	list.names = names;
	list.onChange = onChange;
	<section>{children}</section>
}

function Remove({ name }: { readonly name: string }) @{
	const list = listState();
	<button type="button" data-testid={`remove-${name}`} onClick={() => list.remove(name)}>×</button>
}

function Field({ ...rest }: { readonly 'data-testid'?: string }) @{
	const list = listState();
	<div>
		<input
			{...rest}
			type="text"
			value={list.text}
			onInput={(event) => {
				list.text = (event.target as HTMLInputElement).value;
			}}
		/>
		<output data-testid="text">{list.text}</output>
	</div>
}

/** A press takes a name off the list, whose field is typed in while the page still loads that press's code. */
export default function TypedAheadOfFirstPressPage() @{
	const own = state({ names: ['alpha', 'beta'] as readonly string[] });

	<main>
		<Root names={own.names} onChange={(names: readonly string[]) => { own.names = names; }}>
			<ul data-testid="names">
				@for (const name of own.names; key name) {
					<li>{name}<Remove name={name} /></li>
				}
			</ul>
			<Field data-testid="field" />
		</Root>
	</main>
}
