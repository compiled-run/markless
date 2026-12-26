import { state } from '@markless/core';
import { menu } from '../../index.ts';

// The consumer's opening callback takes a while, as one does that starts loading what the menu lists.
export default function SlowOpening() @{
	const log = state({ rows: 0 });

	<section style="padding: 40px">
		<menu.root
			delay={40}
			closeDelay={40}
			onOpenChange={async () => {
				await new Promise((resolve) => setTimeout(resolve, 100));
				log.rows = log.rows + 1;
			}}
		>
			<menu.trigger data-testid="trigger">File</menu.trigger>
			<menu.content data-testid="content">
				<menu.item value="new" data-testid="item-new">New</menu.item>
				<menu.item value="share" submenu data-testid="sub-item">
					Share <menu.itemcontent data-testid="sub-content">
						<menu.item value="email" data-testid="sub-email">Email</menu.item>
					</menu.itemcontent>
				</menu.item>
			</menu.content>
		</menu.root>
		<p data-testid="rows">{log.rows}</p>
	</section>
}
