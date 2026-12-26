import type { Children } from '@markless/core';

/**
 * A slot still waiting on the owner's pick from a variants round. Dev shows the note, the round link and `children`;
 * a production build never sees it: tooling/pending.ts deletes each `<Pending>` from the page's MDX tree first.
 * `children` is static markup only: MDX passes no component as a child.
 */
export default function Pending({
	round,
	label,
	children,
}: {
	/** The round's address, such as `/_links-early2-variants`. */
	readonly round: string;
	/** The link text, such as `four takes of this example`. */
	readonly label?: string;
	readonly children?: Children;
}) @{
	@if (import.meta.env.DEV) {
		<blockquote class="pending" data-pending={round}>
			<p>
				{'Your pick: '}
				<a href={round}>{label ?? round}</a>
				{'.'}
			</p>
			{children}
		</blockquote>
	}
}
