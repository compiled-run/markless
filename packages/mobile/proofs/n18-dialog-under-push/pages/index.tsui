import { element } from '@markless/core';
import { Link } from '@markless/router';

export default function Home() @{
	const picker = element<HTMLDialogElement>();
	<main>
		<title>Home</title>
		<h1>Home page</h1>
		<button onClick={() => picker?.showModal()}>Pick a site</button>
		<dialog el={picker}>
			<h2>Sites nearby</h2>
			<Link href="/site">Open site page</Link>
			<button onClick={() => picker?.close()}>Close sites</button>
		</dialog>
	</main>
}
