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
		// A press that takes the visitor elsewhere is not overtaken by a reload; a kept submit nothing has sent goes back to the browser.
		const press = input.event as InPlacePress;
		const kept = await press.__mKept;
		if (kept && !kept.sent) return kept.native();
		const at = press.target?.closest?.<HTMLButtonElement>('a[href],button,input');
		if (
			press.__mGo ||
			// Nothing claimed it: typing in a plain field, or a click beside every button.
			(input.eventRecord === null && !(at?.localName === 'button' && press.type === 'click')) ||
			(!press.defaultPrevented &&
				(press.type === 'submit' || at?.hasAttribute('href') || (at?.form && at.type === 'submit')))
		)
			throw error;
		// Firefox and WebKit also fail every file still loading once the visitor leaves by a link or a form, and a reload would cancel that. There the browser's record of files tells: a file the server answered 404 is in it, one dropped on leaving has status 0 (Firefox) or no entry (WebKit).
		// WebKit gives no status, so there the server is asked about every script; no answer counts as still there. A full record (250 files) has no entry of a failed file, and the page stays as it is.
		if (
			/error loading|script failed/.test(failure) &&
			!(
				await Promise.all(
					(performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map(
						({ name, responseStatus = 400 }) =>
							!name.endsWith('.js') ||
							responseStatus < 400 ||
							fetch(name, { method: 'HEAD', cache: 'no-store' }).then(
								(answer) => answer.ok,
								() => true,
							),
					),
				)
			).includes(false)
		)
			throw error;
		sessionStorage.mlChunkReload = failure;
		location.reload();
	}
}

// The marks the inline checks of a form followed or sent in place leave on its submit.
interface InPlacePress {
	readonly type?: string;
	readonly target?: Element | null;
	readonly defaultPrevented?: boolean;
	readonly __mGo?: 1;
	readonly __mKept?: Promise<{ readonly sent?: boolean; readonly native: () => void } | undefined>;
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
