import { savedEdits } from './control-edit-hold.ts';

type Field = HTMLInputElement;

const FIELDS = 'input,textarea,select';

// Fields a rebuild could pair: the same id, or the same kind, name and label.
const alike = (from: Field, to: Field) =>
	from.id
		? from.id === to.id
		: from.localName === to.localName &&
			from.type === to.type &&
			from.name === to.name &&
			from.getAttribute('aria-label') === to.getAttribute('aria-label');

function twin(from: Field, fresh: ReadonlyArray<Field>): Field | undefined {
	const found = fresh.filter((to) => alike(from, to));
	// Rows repeat a field: only the one served with the same value is surely the same row's.
	const [only, more] = found.length > 1 ? found.filter((to) => to.defaultValue === from.defaultValue) : found;
	return more ? undefined : only;
}

/**
 * Before a range is rebuilt: the fields in it the person changed since the save that rebuilds it was sent. The call it
 * returns hands each edit, with focus and selection, to the field in its place.
 */
export function editsLeaving(outgoing: Iterable<unknown>): ((incoming: Iterable<unknown>) => void) | undefined {
	const edited = savedEdits.fields;
	if (!edited?.size) return undefined;
	const left = ([...outgoing] as Field[]).filter((element) => edited.has(element));
	if (!left.length) return undefined;
	const active = document.activeElement;
	const kept = left.map((field) => ({ field, start: field.selectionStart, end: field.selectionEnd }));
	return (incoming) => {
		const fresh = ([...incoming] as Field[]).filter((element) => element.matches(FIELDS));
		for (const { field, start, end } of kept) {
			const to = twin(field, fresh);
			// A chosen file cannot be written.
			if (!to || to.type === 'file') continue;
			if (to.localName === 'select') {
				const chosen = Array.from((field as unknown as HTMLSelectElement).selectedOptions, (option) => option.value);
				const options = [...(to as unknown as HTMLSelectElement).options];
				if (options.some((option) => chosen.includes(option.value)))
					for (const option of options) option.selected = chosen.includes(option.value);
			} else if (to.type === 'checkbox' || to.type === 'radio') to.checked = field.checked;
			else to.value = field.value;
			edited.add(to);
			if (field === active) to.focus({ preventScroll: true });
			if (start != null) to.setSelectionRange(start, end);
		}
	};
}
