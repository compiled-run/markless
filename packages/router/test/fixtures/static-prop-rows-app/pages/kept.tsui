import { computed, state } from '@markless/core';

type Item = { readonly id: number; readonly name: string; readonly tags: string[] };

function Line({ item }: { readonly item: Item }) @{
	let taps = state(0);
	let open = state(false);
	const loud = computed(() => item.name.toUpperCase());

	<li class={item.name.length > 4 ? 'long' : 'short'}>
		<p title={item.name}>{item.name} is {loud}</p>
		<input />
		<button data-tap onClick={() => taps++}>{taps}</button>
		<button data-open onClick={() => (open = !open)}>open</button>
		<button data-say onClick={(event) => (event.currentTarget.value = `${item.name}/${loud}`)}>say</button>
		@for (const tag of item.tags; key tag) {
			<i>{tag}</i>
		}
		@if (open) {
			<b>{item.name}</b>
		}
	</li>
}

function Field({ name }: { readonly name: string }) @{
	let taps = state(0);

	<label title={name}>
		<span>{name}</span>
		<input />
		<button data-tap onClick={() => taps++}>{taps}</button>
	</label>
}

function Verdict({ item }: { readonly item: Item }) @{
	let taps = state(0);

	<li>
		<button data-tap onClick={() => taps++}>{taps}</button>
		@if (item.name.length > 4) {
			<b>long {item.name}</b>
		} @else {
			<b>short {item.name}</b>
		}
	</li>
}

export default function Kept() @{
	let items = state<Item[]>([{ id: 1, name: 'Ann', tags: ['a'] }]);
	let shown = state(true);
	const loaded = computed(async () => await Promise.resolve('loaded'));

	<main data-page="kept">
		<button data-rename onClick={() => (items = items.map((item) => ({ ...item, name: item.name + '!', tags: [...item.tags, item.name] })))}>Rename</button>
		<button data-append onClick={() => (items = [...items, { id: 2, name: 'Bob', tags: [] }])}>Add</button>
		<ul data-list="plain">
			@for (const item of items; key item.id) {
				<Line item={item} />
			}
		</ul>
		<ul data-list="wrapped">
			@for (const item of items; key item.id) {
				<li>{item.name} <Field name={item.name} /></li>
			}
		</ul>
		@if (shown) {
			<ul data-list="arm">
				@for (const item of items; key item.id) {
					<Line item={item} />
				}
			</ul>
		}
		@try {
			<section>
				<p>{loaded}</p>
				<ul data-list="loaded">
					@for (const item of items; key item.id) {
						<Line item={item} />
					}
				</ul>
			</section>
		} @pending {
			<p>loading</p>
		}
		<ul data-list="verdict">
			@for (const item of items; key item.id) {
				<Verdict item={item} />
			}
		</ul>
	</main>
}
