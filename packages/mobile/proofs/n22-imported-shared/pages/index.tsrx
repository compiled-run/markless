import { Link } from '@markless/router';
import { store } from '../lib/store.tsrx';

export default function Home() @{
	const app = store();
	<main>
		<title>Home</title>
		<h1>Home page</h1>
		<p>{`Home taps ${app.taps}`}</p>
		@if (app.phase === 'tapped') {
			<p>Tapped at least once</p>
		}
		<button onClick={() => app.tap()}>Tap at home</button>
		<Link href="/other">Open other</Link>
	</main>
}
