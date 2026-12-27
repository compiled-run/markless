// Pages the sidebar leaves out because another page leads to them: their head and their sitemap line.
import type { NavEntry } from './nav.ts';

export const guides: readonly (NavEntry & { readonly description: string })[] = [
	{
		title: 'Go live on Cloudflare',
		href: '/router/deploying/cloudflare',
		description: 'Put your Markless app on Cloudflare in four steps, then add secret keys, a database, file storage and live updates when you need them.',
	},
];

export const findGuide = (pathname: string) => guides.find((guide) => guide.href === pathname);
