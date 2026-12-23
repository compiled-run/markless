import { computed } from '@markless/core';
import type { PageProps } from '@markless/router';
import { NoteReader } from '../components/note-reader.tsrx';
import { AddressSection } from '../components/address-section.tsrx';

export default function ChildReadWholeUrl({ url }: PageProps) @{
	const tab = computed(() => url.searchParams.get('tab') ?? 'none');

	<main>
		<NoteReader name={tab} />
		<AddressSection address={url} />
		<a data-next href="/child-read-whole-url?tab=b">{'Next'}</a>
		<button type="button" data-save onClick={() => fetch('/api/rows', { method: 'POST' })}>{'Add'}</button>
	</main>
}
