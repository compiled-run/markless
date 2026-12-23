import { Beside, Field, OpenArm, RowState, Rows } from '../parts.tsrx';

export default function Rest() @{
	<div>
		<Rows name="rows" />
		<OpenArm name="arm" />
		<RowState name="states" />
		<Beside name="beside" />
		<Field name="field" />
	</div>
}
