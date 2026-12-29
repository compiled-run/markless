const MEDIA = new Set(['audio', 'video']);
const PROPERTY_ONLY = {
	indeterminate: new Set(['input']),
	muted: MEDIA,
	volume: MEDIA,
	currentTime: MEDIA,
	playbackRate: MEDIA,
	defaultPlaybackRate: MEDIA,
	srcObject: MEDIA,
};

/** A name an element follows only as its property. */
export type ElementPropertyName = keyof typeof PROPERTY_ONLY | 'scrollTop' | 'scrollLeft';

/** A name whose attribute only sets where a form field starts: what it shows later is its property. */
export function isFieldProperty(name: string): boolean {
	return name === 'value' || name === 'checked' || name === 'selected';
}

/** Whether a later write must reach the element's property. A custom element reads its own attributes, so the tag decides too. */
export function isDomPropertyBinding(name: string, tagName: string): boolean {
	return isFieldProperty(name) || isElementProperty(name, tagName);
}

export function isElementProperty(name: string, tagName: string): name is ElementPropertyName {
	if (name === 'scrollTop' || name === 'scrollLeft')
		return !!tagName && tagName !== '*' && !tagName.includes('-');
	return isPropertyOnly(name) && PROPERTY_ONLY[name].has(tagName.toLowerCase());
}

const ELEMENT_PROPERTIES = [...Object.keys(PROPERTY_ONLY), 'scrollTop', 'scrollLeft'];

/** The property an attribute's name stands for, in the property's spelling: HTML lowercases the names it parses. */
export function elementPropertyOf(name: string, tagName: string): ElementPropertyName | undefined {
	const property = ELEMENT_PROPERTIES.find((known) => known.toLowerCase() === name.toLowerCase());
	return property && isElementProperty(property, tagName) ? property : undefined;
}

const isPropertyOnly = (name: string): name is keyof typeof PROPERTY_ONLY =>
	Object.hasOwn(PROPERTY_ONLY, name);
