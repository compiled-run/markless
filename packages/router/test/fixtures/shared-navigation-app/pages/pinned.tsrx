import { Link } from '@markless/router';
import { Notes } from '../lib/notes.tsrx';

export default function Pinned() @{
	<main>
		<h1 data-title>{'Pinned'}</h1>
		<Notes />
		<Link href="/notes" data-go-notes>notes</Link>
	</main>
}
