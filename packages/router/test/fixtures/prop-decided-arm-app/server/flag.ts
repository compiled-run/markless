let open = false;

export function readFlag(): { readonly open: boolean } {
	return { open };
}

export function flipFlag(): void {
	open = !open;
}
