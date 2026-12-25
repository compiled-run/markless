import { computed } from '@markless/core';
import { NoteReader } from './note-reader.tsrx';

export function AddressSection({ address }: { address: URL }) @{
	const tab = computed(() => address.searchParams.get('tab') ?? 'none');

	<section data-section>
		<NoteReader name={`section-${tab}`} />
	</section>
}
