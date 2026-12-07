import { Link } from '@markless/router';
import { feed } from '../lib/store.tsrx';

export default function Home() @{
	const app = feed();
	<main>
		<title>Home</title>
		<h1>Shared script</h1>
		<p>{`Feed ${app.phase}`}</p>
		<p>{`Ticks ${app.ticks}`}</p>
		<p>{`Answer ${app.answer}`}</p>
		<button
			onClick={async () => {
				await app.send('');
				if (app.ok) app.connect();
			}}
		>Send nothing</button>
		<button
			onClick={async () => {
				await app.send('hello');
				if (app.ok) app.connect();
			}}
		>Send hello</button>
		<Link href="/other">Open other</Link>
	</main>
}
