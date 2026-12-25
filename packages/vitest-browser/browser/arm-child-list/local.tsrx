import { state } from '@markless/core';

function Rows({ items, mark }: { readonly items: readonly { readonly key: string }[]; readonly mark: string }) @{
	<ul>
		@for (const item of items; key item.key) {
			<li>{mark}{item.key}</li>
		}
	</ul>
}

export default function Page() @{
	let names = state(['a']);
	let file = state({ mark: '', lines: [] as readonly { readonly key: string }[] });
	let isOpen = state(false);

	<div>
		<button
			type="button"
			onClick={() => {
				file = { mark: '-', lines: [{ key: 'one' }, { key: 'two' }] };
			}}
		>
			Read
		</button>
		<button
			type="button"
			onClick={() => {
				isOpen = !isOpen;
			}}
		>
			Show
		</button>
		<button
			type="button"
			onClick={() => {
				file = { mark: '+', lines: [...file.lines, { key: 'three' }] };
			}}
		>
			Add
		</button>
		@if (isOpen) {
			<Rows items={file.lines} mark={file.mark} />
		}
		@for (const name of names; key name) {
			<i>{name}</i>
		}
	</div>
}
