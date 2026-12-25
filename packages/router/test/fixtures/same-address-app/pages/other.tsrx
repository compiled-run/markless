import { Link } from '@markless/router';
import Shell from '../src/shell.tsrx';

export default function Other() @{
	<Shell>
		<main data-page="other">
			<Link href="/" data-home>Home</Link>
		</main>
	</Shell>
}
