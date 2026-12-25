import { state } from '@markless/core';
import Panel from './panel.tsrx';

export default function ConditionalPropPage() @{
	let parent = state({ v: 'primary' as string | null, item: { v: 'primary' as string | null }, clicks: 0 });

	<main>
		<button type="button" data-unrelated onClick={() => (parent.clicks = parent.clicks + 1)}>{parent.clicks}</button>
		<button type="button" data-parent onClick={() => {
			parent.v = parent.v === null ? 'primary' : null;
			parent.item.v = parent.item.v === null ? 'primary' : null;
		}}>Parent</button>
		<Panel v={parent.v} item={parent.item} />
	</main>
}
