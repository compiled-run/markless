import { Link } from '@markless/router';

export default function Home() @{
	<main>
		<h1>Home</h1>
		<Link href="/jobs">Jobs</Link>
		<Link href="/receipt?step=1">Receipt</Link>
	</main>
}
