import Flip from './theme.tsrx';
import { ArmReader, DeskReader, LoudReader, Reader, RowReader } from './readers.tsrx';

export default function ReadersPage() @{
	<main>
		<Flip />
		<Reader />
		<LoudReader />
		<ArmReader />
		<RowReader />
		<DeskReader />
	</main>
}
