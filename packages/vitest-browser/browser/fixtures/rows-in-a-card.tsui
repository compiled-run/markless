import { state } from '@markless/core';

function OptionalHeading({ on, children }: { readonly on: boolean; readonly children?: unknown }) @{
	<section>@if (on) { <h2>heading</h2> }{children}<p>foot</p></section>
}

function NestedHeading({ children }: { readonly children?: unknown }) @{
	<section><h2><b>heading</b></h2>{children}<p><i>foot</i></p></section>
}

export default function Page() @{
	let items = state(['a', 'b', 'c']);
	let on = state(true);
	<main>
		<button data-drop onClick={() => { items = items.slice(1); }}>drop</button>
		<button data-heading onClick={() => { on = !on; }}>heading</button>
		<OptionalHeading on={on}>@for (const item of items; key item) { <p>{item}</p> }</OptionalHeading>
		<NestedHeading>@for (const item of items; key item) { <p>{item}</p> }</NestedHeading>
	</main>
}
