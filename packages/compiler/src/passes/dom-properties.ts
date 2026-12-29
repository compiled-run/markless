const MEDIA = new Set(['audio', 'video']);
const PROPERTY_ONLY: Readonly<Record<string, ReadonlySet<string>>> = {
	indeterminate: new Set(['input']),
	muted: MEDIA,
	volume: MEDIA,
	currentTime: MEDIA,
	playbackRate: MEDIA,
	defaultPlaybackRate: MEDIA,
	srcObject: MEDIA,
};

/** A name whose attribute only sets where a form field starts: what it shows later is its property. */
export function isFieldProperty(name: string): boolean {
	return name === 'value' || name === 'checked' || name === 'selected';
}

/** Whether a later write must reach the element's property. A custom element reads its own attributes, so the tag decides too. */
export function isDomPropertyBinding(name: string, tagName: string): boolean {
	if (isFieldProperty(name)) return true;
	if (name === 'scrollTop' || name === 'scrollLeft') return !!tagName && tagName !== '*' && !tagName.includes('-');
	return Object.hasOwn(PROPERTY_ONLY, name) && PROPERTY_ONLY[name]!.has(tagName.toLowerCase());
}
