const running = new Map<string, () => void>();

/** A page's first load is short; a later one runs until the test calls `finish`, so a look at its marks cannot come too late. */
export function loading(name: string, first: boolean): Promise<void> {
	return new Promise((resolve) => {
		if (first) setTimeout(resolve, 10);
		else running.set(name, resolve);
	});
}

const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));

/** Ends a running load once its marks have been on screen, for the sampler to have seen them. */
export async function finish(name: string): Promise<void> {
	await frame();
	await frame();
	const end = running.get(name);
	if (!end) throw new Error(`No load named ${name} is running.`);
	running.delete(name);
	end();
}
