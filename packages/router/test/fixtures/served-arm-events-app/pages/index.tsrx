import { Link } from '@markless/router';

export default function Index() @{
	<nav>
		<Link href="/async-inline" data-to="/async-inline">async inline</Link>
		<Link href="/async-child" data-to="/async-child">async child</Link>
		<Link href="/async-nested" data-to="/async-nested">async nested</Link>
		<Link href="/async-beside-child" data-to="/async-beside-child">async beside child</Link>
		<Link href="/async-streamed" data-to="/async-streamed">async streamed</Link>
		<Link href="/async-confirm" data-to="/async-confirm">async confirm</Link>
		<Link href="/prop-inline" data-to="/prop-inline">prop inline</Link>
		<Link href="/prop-child" data-to="/prop-child">prop child</Link>
		<Link href="/shared-inline" data-to="/shared-inline">shared inline</Link>
		<Link href="/shared-child" data-to="/shared-child">shared child</Link>
	</nav>
}
