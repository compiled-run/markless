import { computed, state } from '@markless/core';
import { basket } from '../components/basket.tsrx';

type Line = { id: string; qty: number };

function Passed({ total, onAdd }: { readonly total: number; readonly onAdd: () => void }) @{
	<button type="button" data-read="prop" onClick={(event) => { const button = event.currentTarget as HTMLButtonElement; onAdd(); button.value = String(total); }}>prop</button>
}

function Own({ factor, total, onAdd }: { readonly factor: number; readonly total: number; readonly onAdd: () => void }) @{
	let mine = state(1);
	const scaled = computed(() => mine * factor);
	const over = computed(() => total * 10);
	<div>
		<button type="button" data-read="own-prop" onClick={(event) => { mine++; event.currentTarget.value = String(scaled); }}>own</button>
		<button type="button" data-read="own-over-prop" onClick={(event) => { const button = event.currentTarget as HTMLButtonElement; onAdd(); button.value = String(over); }}>over</button>
	</div>
}

function Shared() @{
	const cart = basket();
	<div>
		<button type="button" data-read="shared" onClick={(event) => { cart.units++; event.currentTarget.value = String(cart.doubled); }}>shared</button>
		<button type="button" data-read="shared-method" onClick={(event) => { cart.add(); event.currentTarget.value = String(cart.doubled); }}>shared method</button>
	</div>
}

function Row({ name }: { readonly name: string }) @{
	let taps = state(1);
	const twice = computed(() => `${name}${taps * 2}`);
	<li><button type="button" data-read={`row-${name}`} onClick={(event) => { taps++; event.currentTarget.value = twice; }}>{name}</button></li>
}

export default function Derived() @{
	let count = state(1);
	const doubled = computed(() => count * 2);
	const plusOne = computed(() => doubled + 1);

	let shownCount = state(1);
	const shownDouble = computed(() => shownCount * 2);

	const box = state({ w: 2, h: 3 });
	const area = computed(() => box.w * box.h);

	const lines = state<Line[]>([{ id: 'a', qty: 1 }]);
	const sum = computed(() => lines.reduce((all, line) => all + line.qty, 0));

	let called = state(1);
	const calledDouble = computed(() => called * 2);
	const bump = () => { called++; };

	let waited = state(1);
	const waitedDouble = computed(() => waited * 2);

	let looped = state(0);
	const loopedDouble = computed(() => looped * 2);

	let owned = state(1);
	const ownedDouble = computed(() => owned * 2);

	let dropped = state('');
	const loaded = computed(async () => await Promise.resolve(['a', 'b', 'c']));
	const kept = computed(() => loaded.filter((entry) => entry !== dropped).length);

	let before = state(1);
	const beforeDouble = computed(() => before * 2);

	let names = state(['x', 'y']);

	<main>
		<button type="button" data-read="local" onClick={(event) => { count++; event.currentTarget.value = String(doubled); }}>local</button>
		<button type="button" data-read="chain" onClick={(event) => { count++; event.currentTarget.value = String(plusOne); }}>chain</button>
		<button type="button" data-read="shown" onClick={(event) => { shownCount++; event.currentTarget.value = String(shownDouble); }}>shown</button>
		<output data-shown>{shownDouble}</output>
		<button type="button" data-read="object" onClick={(event) => { box.w = box.w + 2; event.currentTarget.value = String(area); }}>object</button>
		<button type="button" data-read="array" onClick={(event) => { lines.push({ id: 'b', qty: 4 }); event.currentTarget.value = String(sum); }}>array</button>
		<button type="button" data-read="called" onClick={(event) => { bump(); event.currentTarget.value = String(calledDouble); }}>called</button>
		<button type="button" data-read="await" onClick={async (event) => { const button = event.currentTarget as HTMLButtonElement; await Promise.resolve(); waited++; button.value = String(waitedDouble); }}>await</button>
		<button type="button" data-read="loop" onClick={(event) => { const seen: number[] = []; for (let i = 0; i < 3; i++) { looped++; seen.push(loopedDouble); } event.currentTarget.value = seen.join(); }}>loop</button>
		<Passed total={ownedDouble} onAdd={() => owned++} />
		<Own factor={ownedDouble} total={ownedDouble} onAdd={() => owned++} />
		<button type="button" data-read="list" onClick={[() => { count++; }, (event) => { event.currentTarget.value = String(doubled); }]}>list</button>
		<button type="button" data-read="timer" onClick={(event) => { const button = event.currentTarget as HTMLButtonElement; setTimeout(() => { waited++; button.value = String(waitedDouble); }); }}>timer</button>
		@try { <p data-kept>{kept}</p> } @pending { <p>wait</p> }
		<button type="button" data-read="loaded" onClick={(event) => { dropped = 'a'; event.currentTarget.value = String(kept); }}>loaded</button>
		<button type="button" data-read="before" onClick={(event) => { event.currentTarget.value = String(beforeDouble); before = beforeDouble + 1; }}>before</button>
		<Shared />
		<ul>
			@for (const name of names; key name) {
				<Row name={name} />
			}
		</ul>
		<button type="button" data-more onClick={() => names.push('z')}>more</button>
	</main>
}
