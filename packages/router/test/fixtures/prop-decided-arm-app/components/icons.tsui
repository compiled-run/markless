export function StarIcon({ tone }: { readonly tone: string }) @{
	<svg data-icon class={`star ${tone}`} viewBox="0 0 10 10">
		<path d="M5 0L6 4L10 5L6 6L5 10L4 6L0 5L4 4Z" />
	</svg>
}

export function Tag({ name }: { readonly name: string }) @{
	<span class="tag">{name}</span>
}

export function Pick({ id, onPick }: { readonly id: string; readonly onPick: (id: string) => void }) @{
	<button type="button" data-pick={id} onClick={() => onPick(id)}>{id}</button>
}

export type Fruit = { readonly id: string; readonly name: string; readonly tone: string };

export function Basket({ owner, fruits }: { readonly owner: { readonly name: string }; readonly fruits: readonly Fruit[] }) @{
	<div>
		<b>{owner.name}</b>
		@for (const fruit of fruits; key fruit.id) {
			<i>{fruit.name}</i>
		}
	</div>
}
