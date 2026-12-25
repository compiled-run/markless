import { NoteReader } from './note-reader.tsrx';

export function NoteSection({ tab }: { tab: string }) @{
	<section data-section>
		<NoteReader name={`section-${tab}`} />
	</section>
}
