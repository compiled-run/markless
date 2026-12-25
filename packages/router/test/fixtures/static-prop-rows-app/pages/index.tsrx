import { Link } from '@markless/router';

export default function Home() @{
	<main data-page="home">
		<Link href="/library" data-nav="library">Library</Link>
		<Link href="/fixed-text" data-nav="fixed-text">Fixed text</Link>
	</main>;
}
