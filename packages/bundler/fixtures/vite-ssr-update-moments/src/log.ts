type Log = { __moments?: string[] };

/** Records which moment ran on which list, with the row count the list had when it ran. */
export function note(moment: string, element: Element): void {
	const list = element.hasAttribute('data-list') ? element : element.parentElement!;
	((globalThis as Log).__moments ??= []).push(`${list.getAttribute('data-list')}:${moment}:${list.children.length}`);
}
