import { Panel, Tab, Tabs } from './tabs.tsrx';

export default function TabsPage() @{
	<section>
		<div data-group="one">
			<Tabs open="a">
				<Tab name="a" />
				<Tab name="b" />
				<Panel />
			</Tabs>
		</div>
		<div data-group="two">
			<Tabs open="b">
				<Tab name="a" />
				<Tab name="b" />
				<Panel />
			</Tabs>
		</div>
	</section>
}
