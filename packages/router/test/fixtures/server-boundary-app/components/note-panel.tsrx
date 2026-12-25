import { NoteReader } from './note-reader.tsrx';

export function NotePanel({ name }: { name: string }) @{
	<section data-panel>
		<NoteReader name={name} />
	</section>
}
