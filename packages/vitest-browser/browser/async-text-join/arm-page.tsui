import { computed, state } from '@markless/core';

export default function ArmTextJoinPage() @{
	let asked = state(901);
	const category = computed(async () => {
		const products = asked;
		return products < 0 ? null : { products };
	});
	<section>
		<button data-one onClick={() => (asked = 1)}>one</button>
		<button data-none onClick={() => (asked = -1)}>none</button>
		<button data-many onClick={() => (asked = 7)}>many</button>
		@try {
			@if (category === null) {
				<h1>none</h1>
			} @else {
				<h1>{category.products} {category.products === 1 ? 'Product' : 'Products'}{asked > 5 ? '!' : '.'}</h1>
			}
		} @catch {
			<h1>failed</h1>
		}
	</section>
}
