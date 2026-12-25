import { Link } from '@markless/router';
import { TallyButtons, tally } from '../lib/tally.tsrx';

export default function TallyNext() @{
	const t = tally();
	<main>
		<h1 data-title>{'TallyNext'}</h1>
		<p data-count>{t.count}</p>
		<TallyButtons />
		<Link href="/tally" data-go-other>other</Link>
		<Link href="/empty" data-go-empty>empty</Link>
	</main>
}
