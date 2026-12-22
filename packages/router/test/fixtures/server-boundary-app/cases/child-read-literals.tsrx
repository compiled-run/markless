import type { PageProps } from '@markless/router';
import { NoteReader } from '../components/note-reader.tsrx';
import StageReader from '../components/stage-reader.tsrx';

export default function ChildReadLiterals({ http }: PageProps) @{
	const admin = (http.request.headers.get('cookie') ?? '').includes('role=admin');

	<main>
		<StageReader stage="won" />
		<NoteReader name="left" />
		<NoteReader name="right" />
		@if (admin) {
			<NoteReader name="secret" />
		}
		<button type="button" data-save onClick={() => fetch('/api/rows', { method: 'POST' })}>{'Add'}</button>
	</main>
}
