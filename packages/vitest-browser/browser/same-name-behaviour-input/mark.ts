export const mark = (first: string) => (element: HTMLElement) => {
	const update = (next: string) => {
		element.dataset.has = String(next);
	};
	update(first);
	return { update };
};
