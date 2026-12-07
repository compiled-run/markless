import { feed as appFeed } from '../lib/store.tsrx';

export default function Other() @{
	const store = appFeed();
	<main>
		<title>Other</title>
		<h1>Other page</h1>
		<p>{`Seen ticks ${store.ticks}`}</p>
		<p>{`Seen feed ${store.phase}`}</p>
	</main>
}
