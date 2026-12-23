import { computed, state } from '@markless/core';
import { Link } from '@markless/router';
import { Beside, Counter, Field, OpenArm, RowState, Rows, Toggle } from '../src/parts.tsrx';

const read = <T,>(value: T) => new Promise<T>((done) => setTimeout(done, 400, value));

export default function Slow() @{
	let shown = state(true);
	let total = state(0);
	const page = computed(async () => ({ title: await read('Slow') }));

	<main>
		<aside data-static><p>a note</p></aside>
		<nav>
			<a href="#top">top</a>
			<Link href="/" data-go>home</Link>
		</nav>
		<Counter name="first" />
		@try {
			<article>
				<h1>{page.title}</h1>
				@if (shown) {
					<div id="dialog" data-part="dialog">
						<p>{page.title}</p>
						<Toggle name="inside" />
						<button type="button" data-close onClick={() => { shown = false; }}>close</button>
					</div>
				}
				<Toggle name="toggle" />
				<Rows name="rows" />
				<OpenArm name="arm" />
				<RowState name="states" />
				<Beside name="beside" />
			</article>
		} @pending {
			<p data-pending>loading</p>
		}
		<Field name="field" />
		<section data-part="page">
			<p>total {total}</p>
			<button type="button" data-press onClick={() => total++}>sum</button>
		</section>
		<footer data-static><p>end of page</p></footer>
	</main>
}
