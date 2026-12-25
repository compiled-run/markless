import { state } from '@markless/core';

function Menu({ items }: { readonly items: readonly string[] }) @{
	let isOpen = state(false);

	<section>
		<button type="button" data-menu onClick={() => (isOpen = !isOpen)}>Menu</button>
		@if (isOpen) {
			<ul>
				@for (const item of items; key item) {
					<li>{item}</li>
				}
			</ul>
		}
	</section>
}

export default function ClosedMenu() @{
	<main>
		<Menu items={['cut', 'copy', 'paste']} />
	</main>
}
