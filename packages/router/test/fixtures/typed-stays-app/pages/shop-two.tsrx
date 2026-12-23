import Card from '../src/card.tsrx';
import ShopLayout from '../src/shop-layout.tsrx';

export default function ShopTwo() @{
	<ShopLayout asked="two">
		<h1 data-shop>Two</h1>
		<Card start="two"><p>About two</p></Card>
		<input name="own" aria-label="Own" value="two" data-own-field />
	</ShopLayout>
}
