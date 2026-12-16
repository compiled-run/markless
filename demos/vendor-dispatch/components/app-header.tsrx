import { Link } from '@markless/router';

export default function AppHeader() @{
	<header class="app-header">
		<style>
			.app-header {
				display: flex;
				flex-wrap: wrap;
				gap: 8px 24px;
				align-items: baseline;
				padding: 12px 24px;
				border-bottom: 1px solid #d0d0d0;
			}
			.name {
				margin: 0;
				font-size: 1.25rem;
			}
			.pages {
				display: flex;
				flex-wrap: wrap;
				gap: 8px 16px;
			}
		</style>

		<p class="name">Dispatch</p>
		<nav class="pages" aria-label="Pages">
			<Link href="/">Jobs</Link>
			<Link href="/agent">Agent</Link>
			<Link href="/queue">Queue</Link>
			<Link href="/work-orders">Work orders</Link>
		</nav>
	</header>
}
