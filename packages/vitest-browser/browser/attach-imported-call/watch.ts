export function watch(element: HTMLElement, label = 'watched'): void {
	element.setAttribute('data-watched', label);
}

export function labelled(options: { readonly label: string }) {
	return (element: HTMLElement) => watch(element, options.label);
}
