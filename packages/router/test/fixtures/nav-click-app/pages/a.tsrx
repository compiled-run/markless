import { Link } from '@markless/router';
import Counter from '../lib/counter.tsrx';
import { StylePicker } from '../lib/style.tsrx';

export default function A() @{
	<>
		<main data-page="a">
			<title>A</title>
			<h1>A</h1>
			<StylePicker />
			<Link href="/b" data-to-b>To B</Link>
		</main>
		<Counter />
	</>
}
