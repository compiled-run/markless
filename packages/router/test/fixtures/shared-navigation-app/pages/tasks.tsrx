import { Link } from '@markless/router';
import { Tasks } from '../lib/tasks.tsrx';

export default function TasksPage() @{
	<main>
		<h1 data-title>{'Tasks'}</h1>
		<Tasks />
		<Link href="/tasks-next" data-go>other</Link>
	</main>
}
