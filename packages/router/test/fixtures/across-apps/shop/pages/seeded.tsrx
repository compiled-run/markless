import { app } from '@markless-internal/app';
import { cart } from '@acme/state';

export default function SeededShop() @{
	cart.count = 3;
	<main data-app="shop">
		<p data-count>{cart.count}</p>
		<button type="button" data-add onClick={() => cart.add()}>Add to cart</button>
		<footer>{app('widget')}</footer>
	</main>
}
