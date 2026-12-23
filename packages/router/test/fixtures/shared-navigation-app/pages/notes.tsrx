import { Link } from '@markless/router';
import { Notes } from '../lib/notes.tsrx';

export default function Notes() @{
	<main>
		<h1 data-title>{'Notes'}</h1>
		<Notes />
		<Link href="/pinned" data-go-pinned>pinned</Link>
	</main>
}
