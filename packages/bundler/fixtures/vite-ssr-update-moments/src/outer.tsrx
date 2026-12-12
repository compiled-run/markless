import { List } from './list.tsrx';

export function Outer() @{
	<div class="outer">
		<List name="nested" tag="still" />
	</div>
}
