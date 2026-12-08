import { Link } from '@markless/router';
import Counter from '../lib/counter.tsrx';
import { StylePicker } from '../lib/style.tsrx';

export default function B() @{
	<>
		<main data-page="b">
			<title>B</title>
			<h1>B</h1>
			<StylePicker />
			<Link href="/a" data-to-a>To A</Link>
		</main>
		<Counter />
	</>
}
