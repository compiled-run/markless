import { Link } from '@markless/router';
import { TallyButtons, tally } from '../lib/tally.tsrx';

export default function Tally() @{
	const t = tally();
	<main>
		<h1 data-title>{'Tally'}</h1>
		<p data-count>{t.count}</p>
		<TallyButtons />
		<Link href="/tally-next" data-go-other>other</Link>
		<Link href="/empty" data-go-empty>empty</Link>
	</main>
}
