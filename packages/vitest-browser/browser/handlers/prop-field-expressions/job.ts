export type Job = { readonly id: number; readonly title: string; readonly state: string; readonly createdAt: number; readonly tags: ReadonlyArray<string> };

export function format(at: number): string {
	return `day ${at}`;
}

export function hrefFor(path: string, params: { readonly id: string }): string {
	return path.replace('[id]', params.id);
}
