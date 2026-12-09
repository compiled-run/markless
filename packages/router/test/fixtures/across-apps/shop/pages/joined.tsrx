import { app } from '@markless-internal/app';
import { cart } from '@acme/state';

export default function JoinedShop() @{
	<main data-app="shop">
		<header>{app('widget')}</header>
		<p data-count>{cart.count}</p>
		<button type="button" data-add onClick={() => cart.add()}>Add to cart</button>
		<button type="button" data-set onClick={() => (cart.count = 10)}>Set ten</button>
	</main>
}
