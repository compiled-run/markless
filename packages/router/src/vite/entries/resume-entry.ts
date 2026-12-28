import { mdxResumeModules, tsrxResumeModules } from 'virtual:markless-router/dev-resume-modules';

const routeResumeModules = new Map<unknown, Promise<unknown>>();

export async function resumeContainerEvent(input: {
	readonly root: ParentNode;
	readonly [key: string]: unknown;
}) {
	const route = routeFromRoot(input.root);
	const file = route?.file;
	// The page this event belongs to: a navigation that keeps the container starts a new one while the route module loads.
	const life = (input.root as { readonly __mL?: object }).__mL;
	try {
		const routeResumeModule = route ? await loadRouteResumeModule(route) : undefined;
		if ((input.root as { readonly __mL?: object }).__mL !== life) return;
		const resume = (routeResumeModule as RouteResumeModule | undefined)?.resumeContainerEvent;
		if (typeof resume !== 'function') {
			throw new Error(
				`Markless Router could not resume route module: ${file ?? '<unknown>'}`,
			);
		}
		await resume(input);
	} catch (error) {
		const failure = `${error}`;
		// A gesture needing a chunk a deploy removed reloads once; the failure names the chunk's hashed URL.
		if (
			import.meta.env.DEV ||
			!input.event ||
			!/imported module|script failed/.test(failure) ||
			sessionStorage.mlChunkReload === failure
		) {
			throw error;
		}
		// Firefox and WebKit also fail every file still loading once the visitor leaves by a link or a form, and a reload would cancel that: there the server says whether the file is gone.
		// WebKit names no file. The route's own file then answers for all: it names the others by their hashes, so a deploy that removes one removes it too.
		const url = /script failed/.test(failure)
			? route?.resume?.[0]
			: /error loading .*: (\S+)$/.exec(failure)?.[1];
		if (
			url &&
			(await fetch(url, { method: 'HEAD', cache: 'no-store' }).then(
				(answer) => answer.ok,
				() => true,
			))
		)
			throw error;
		sessionStorage.mlChunkReload = failure;
		location.reload();
	}
}

interface RouteResumeModule {
	readonly resumeContainerEvent?: (input: unknown) => unknown;
}

// The route resume module of the page `root` holds, for the swap that binds it to live shared() values.
export function routeModule(root: ParentNode): Promise<unknown> | undefined {
	const route = routeFromRoot(root);
	return route && loadRouteResumeModule(route);
}

interface RouteScript {
	readonly file?: string;
	// The built chunk holding the route's resume module, then the export evaluating it inside a pack and the one holding it.
	readonly resume?: readonly [url: string, evaluate?: string, read?: string];
}

function loadRouteResumeModule(route: RouteScript): Promise<unknown> | undefined {
	const [url, evaluate, read] = route.resume ?? [];
	const key = url ?? (route.file && devResumeModuleLoader(route.file));
	if (!key) return undefined;
	let pending = routeResumeModules.get(key);
	if (!pending) {
		pending = (
			typeof key === 'string'
				? import(/* @vite-ignore */ key).then((module: Record<string, () => unknown>) => {
						const evaluated = evaluate ? module[evaluate]!() : module;
						return read ? module[read] : evaluated;
					})
				: import.meta.env.DEV
					? // The browser keeps a failed module import for its URL, so a dev compile that failed once is asked for again under a fresh URL.
						key().catch((error: unknown) => {
							if (!route.file) throw error;
							const file = route.file.startsWith('/') ? route.file : `/${route.file}`;
							return import(/* @vite-ignore */ `${file}?import&markless-resume&t=${Date.now()}`);
						})
					: key()
		).catch((error: unknown) => {
			routeResumeModules.delete(key);
			throw error;
		});
		routeResumeModules.set(key, pending);
	}
	return pending;
}

function devResumeModuleLoader(file: string): (() => Promise<unknown>) | undefined {
	const loaders = file.endsWith('.mdx') ? mdxResumeModules : tsrxResumeModules;
	return loaders?.[file] ?? loaders?.[`/${file}`];
}

function routeFromRoot(root: ParentNode): RouteScript | undefined {
	const script = root.querySelector?.('script[type="@markless/core/route"]');
	const text = script?.textContent;
	if (!text) {
		return undefined;
	}

	try {
		const route = JSON.parse(text) as RouteScript;
		return typeof route.file === 'string' ? route : undefined;
	} catch {
		return undefined;
	}
}
