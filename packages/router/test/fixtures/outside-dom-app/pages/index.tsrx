import { state } from '@markless/core';
import { Link } from '@markless/router';
import { Beside, Counter, Field, OpenArm, RowState, Rows, Toggle } from '../src/parts.tsrx';

export default function Home() @{
	let shown = state(true);
	let total = state(0);

	<main>
		<aside data-static><p>a note</p></aside>
		<nav>
			<a href="#top">top</a>
			<Link href="/loaded" data-go>loaded</Link>
		</nav>
		<Counter name="first" />
		@if (shown) {
			<div id="dialog" data-part="dialog">
				<p>dialog text</p>
				<Toggle name="inside" />
				<button type="button" data-close onClick={() => { shown = false; }}>close</button>
			</div>
		}
		<Toggle name="toggle" />
		<Rows name="rows" />
		<OpenArm name="arm" />
		<RowState name="states" />
		<Beside name="beside" />
		<Field name="field" />
		<section data-part="page">
			<p>total {total}</p>
			<button type="button" data-press onClick={() => total++}>sum</button>
		</section>
		<footer data-static><p>end of page</p></footer>
	</main>
}
