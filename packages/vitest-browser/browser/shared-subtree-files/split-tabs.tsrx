import { tabs } from './tabs.tsrx';
import { SplitPanel } from './split-panel.tsrx';

export function SplitTabs() @{
	<div data-tabs>
		<button type="button" data-next onClick={() => (tabs.open = tabs.open + 1)}>Next</button>
		<SplitPanel />
	</div>
}
