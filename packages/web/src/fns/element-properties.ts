import {
	isElementProperty,
	type ElementPropertyName,
} from '../../../serializer/src/protocol/dom-properties.ts';

type PropertyElement = Partial<
	Pick<HTMLInputElement & HTMLMediaElement, ElementPropertyName | 'tagName'>
>;

/** Sets a name only the element's property follows, such as `indeterminate`; its attribute alone shows nothing. */
export function writeElementProperty(
	node: object,
	name: string,
	value: unknown,
	text: string | null,
): void {
	const element: PropertyElement = node;
	if (!isElementProperty(name, element.tagName ?? '')) return;
	const shown = element[name];
	if (typeof shown === 'boolean') Object.assign(element, { [name]: text !== null });
	// A row compared by its markup has only the text of an object.
	else if (value != null && (typeof value !== 'string' || typeof shown !== 'object'))
		Object.assign(element, { [name]: value });
}
