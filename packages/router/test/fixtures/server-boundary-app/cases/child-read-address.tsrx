import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { NoteReader } from '../components/note-reader.tsrx';
import { NoteSection } from '../components/note-section.tsrx';

export default function ChildReadAddress({ url }: PageProps) @{
	const tab = computed(() => url.searchParams.get('tab') ?? 'none');

	<main>
		<NoteReader name={tab} />
		<NoteSection tab={tab} />
		<a data-next href="/child-read-address?tab=b">{'Next'}</a>
		<button type="button" data-save onClick={() => fetch('/api/rows', { method: 'POST' })}>{'Add'}</button>
	</main>
}
