import Flip from './theme.tsrx';
import { ArmReader, DeskReader, LoudReader, PartsReader, Reader, RowReader } from './readers.tsrx';

export default function ReadersPage() @{
	<main>
		<Flip />
		<Reader />
		<LoudReader />
		<PartsReader />
		<ArmReader />
		<RowReader />
		<DeskReader />
	</main>
}
