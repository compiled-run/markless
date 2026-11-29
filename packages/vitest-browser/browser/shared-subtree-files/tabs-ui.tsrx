import { tabs } from './tabs.tsrx';

export function Tabs() @{
	<div data-tabs>
		<button type="button" data-next onClick={() => (tabs.open = tabs.open + 1)}>Next</button>
		<Panel />
	</div>
}

function Panel() @{
	<p data-panel>open {tabs.open}</p>
}
