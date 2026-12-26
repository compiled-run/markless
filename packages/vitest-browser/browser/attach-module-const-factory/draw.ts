export function drawHtml<A, B>(render: (a: A, b: B) => string) {
	return (a: A, b: B) => (element: HTMLElement) => {
		element.innerHTML = render(a, b);
		return {
			update(nextA: A, nextB: B) {
				element.innerHTML = render(nextA, nextB);
			},
			cleanup() {
				element.innerHTML = '';
			},
		};
	};
}

export function marker(label: string) {
	return (element: HTMLElement) => {
		element.dataset.mark = label;
	};
}
