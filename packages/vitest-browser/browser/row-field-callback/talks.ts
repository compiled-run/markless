export interface Talk {
	readonly id: string;
	readonly isOpen: boolean;
	readonly first: { readonly id: string; readonly words: string };
}
export const talk = (id: string): Talk => ({ id, isOpen: true, first: { id: `${id}-1`, words: id } });
