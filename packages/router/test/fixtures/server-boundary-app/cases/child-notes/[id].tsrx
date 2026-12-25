import type { PageProps } from '@markless/router';
import { AddRowButton } from '../../components/add-row-button.tsrx';
import { NoteReader } from '../../components/note-reader.tsrx';

export default function ChildNote({ params }: PageProps<{ id: string }>) @{
	<main>
		<NoteReader name={params.id} />
		<AddRowButton />
	</main>
}
