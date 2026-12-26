export async function loadResource(): Promise<string> {
	if (import.meta.env.SSR) {
		const { resource } = await import('../server/resource.ts');
		return `${resource.name} ${resource.id}`;
	}
	const { id, name } = (await (await fetch('/api/resource')).json()) as {
		id: number;
		name: string;
	};
	return `${name} ${id}`;
}
