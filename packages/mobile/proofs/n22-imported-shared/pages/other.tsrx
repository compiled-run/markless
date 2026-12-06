import { store as appStore } from '../lib/store.tsrx';

export default function Other() @{
	const app = appStore();
	<main>
		<title>Other</title>
		<h1>Other page</h1>
		<p>{`Other taps ${app.taps}`}</p>
		<p>{app.summary}</p>
		<button onClick={() => app.tap()}>Tap here</button>
	</main>
}
