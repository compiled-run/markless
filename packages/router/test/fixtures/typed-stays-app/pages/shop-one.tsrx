import Card from '../src/card.tsrx';
import ShopLayout from '../src/shop-layout.tsrx';

export default function ShopOne() @{
	<ShopLayout asked="one">
		<h1 data-shop>One</h1>
		<Card start="one"><p>About one</p></Card>
		<input name="own" aria-label="Own" value="one" data-own-field />
	</ShopLayout>
}
