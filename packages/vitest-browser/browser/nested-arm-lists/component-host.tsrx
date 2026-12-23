import ComponentPanel from './component-panel.tsrx';
import { desk } from './desk.tsrx';

export default function ComponentHost() @{
	const box = desk();
	<form>
		@if (box.note) {
			<ComponentPanel />
		}
	</form>
}
