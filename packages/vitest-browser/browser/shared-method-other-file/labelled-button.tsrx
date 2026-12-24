import { computed } from '@markless/core';
import { labelled } from './labelled-store.tsrx';

export default function LabelledButton({ open }: { readonly open: boolean }) @{
	const store = labelled();
	const label = computed(() => (open ? store.label : null));

	<button onClick={() => { if (label) store.addTwice(); }}>{label?.text ?? 'closed'}</button>
}
