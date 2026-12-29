import { protocolGlobalEvent } from '@markless/serializer/protocol-global-events';

type Field = HTMLInputElement & {
	readonly options?: HTMLSelectElement['options'];
	readonly __mW?: Map<string, unknown>;
};
/** On an event record: whether its handlers may run for what a browser put back; absent when the build cannot tell. */
export type Refill = { readonly refill?: boolean };
type RefillEvent = Refill & { readonly eventName: string };

/** Written on an element whose handlers do more than change the page: a choice inside it is not made again. */
export const PUTS_BACK_ATTRIBUTE = 'm:back';

/** The replay as authored; a build serves it minified. */
export function authoredRefilledFieldsSource(): string {
	return replayRefilledFields.toString();
}

const editOf = (eventName: string) => {
	const type = protocolGlobalEvent(eventName)?.type ?? eventName;
	return type === 'input' || type === 'change';
};

/** Whether a choice this event hears goes back to what the page was sent with. */
export const putsRefillBack = ({ eventName, refill }: RefillEvent) =>
	refill === false || (!refill && editOf(eventName));

/** The call served only when an edit of a form field runs a handler; no choice is made again where not every element is `marked`. */
export function createInlineRefilledFieldsSource(
	events: ReadonlyArray<RefillEvent>,
	replay = authoredRefilledFieldsSource(),
	marked = true,
): string {
	if (!events.some((event) => event.refill === false || editOf(event.eventName))) return '';
	const everywhere = !marked || events.some((event) => protocolGlobalEvent(event.eventName) && putsRefillBack(event));
	return `;(${replay})(${JSON.stringify(PUTS_BACK_ATTRIBUTE.replace(':', '\\:'))}${everywhere ? ',1' : ''});`;
}

/**
 * A browser that loads a page again puts back what the visitor had typed and chosen, and raises no event for it.
 * Serialized into a served page, so it uses nothing outside its body.
 */
function replayRefilledFields(putsBack: string, everywhere?: 1): void {
	const [loaded] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
	const root = document.currentScript?.closest('[data-async-container]');
	if (!root || !/^(reload|back_forward)$/.test(loaded?.type as string)) return;
	const edited = new Set<EventTarget | null>();
	addEventListener('input', (event) => edited.add(event.target), true);
	const shown = (field: Field) =>
		field.options ? [...field.options].map((option) => option.selected) + '' : field.checked + field.value;
	// Chromium refills after `load`.
	addEventListener(
		'pageshow',
		() => {
			for (const field of root.querySelectorAll<Field>('input,textarea,select')) {
				// What the field shows untouched, worked out by the browser on a copy.
				const form = document.createElement('form');
				const served = form.appendChild(field.cloneNode(true)) as Field;
				// A field may be named `reset`.
				HTMLFormElement.prototype.reset.call(form);
				const written = field.__mW && [...field.__mW];
				if (
					edited.has(field) ||
					shown(field) === shown(served) ||
					written?.every(([name, value]) => field[name as 'value'] === (name === 'value' ? String(value ?? '') : value))
				)
					continue;
				const ticks = /^(checkbox|radio)$/.test(field.type);
				if ((ticks || field.options) && (everywhere || field.closest(`[${putsBack}]`))) {
					if (ticks) field.checked = served.checked;
					else [...field.options!].forEach((option, at) => (option.selected = served.options![at]!.selected));
					written?.forEach(([name, value]) => (field[name as 'value'] = value as string));
				} else if (field.type !== 'radio' || field.checked)
					for (const type of ['input', 'change'])
						field.dispatchEvent(new (type === 'input' && !ticks && !field.options ? InputEvent : Event)(type, { bubbles: true }));
			}
		},
		{ once: true },
	);
}
