import { Link } from '@markless/router';
import { Tasks } from '../lib/tasks.tsrx';

export default function NextPage() @{
	<main>
		<h1 data-title>{'Next'}</h1>
		<Tasks />
		<Link href="/tasks" data-go>other</Link>
	</main>
}
