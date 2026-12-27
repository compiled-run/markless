import { computed } from '@markless/core';
import { tabHref } from './tabs.ts';

export default function TicketBody({ title, address }: { readonly title: string; readonly address: string }) @{
	const overviewHref = computed(() => tabHref(address, 'overview'));
	const activityHref = computed(() => tabHref(address, 'activity'));

	<article>
		<h2>{title}</h2>
		<nav>
			<a href={overviewHref}>Overview</a>
			<a href={activityHref}>Activity</a>
		</nav>
	</article>
}
