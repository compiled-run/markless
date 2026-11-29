import { SplitTabs } from './split-tabs.tsrx';

export default function SplitPage() @{
	<section>
		<div data-group="one"><SplitTabs /></div>
		<div data-group="two"><SplitTabs /></div>
	</section>
}
