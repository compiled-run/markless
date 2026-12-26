import { cart } from '@acme/state';

export default function CartWidget() @{
	<aside data-app="widget">
		<span data-count>{cart.count}</span>
		<button type="button" data-one onClick={() => cart.add()}>One more</button>
		<button type="button" data-add onClick={() => (cart.count = cart.count + 5)}>Five more</button>
	</aside>
}
