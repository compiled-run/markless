// Adding a project: a folder on the server's machine, a new one from a name, or a clone. After T3 Code's CommandPalette.tsx (MIT).
import {
	addProjectRemoteSourceLabel,
	addProjectRemoteSourcePathHint,
	type AddProjectRemoteSource,
	getCloneDestinationBrowsePath,
	getCloneDestinationPath,
	getCloneDirectoryLeafName,
	getCloneDirectoryPath,
	getNewProjectPathPreview,
	githubIncompleteOwnerRepositoryMessage,
	normalizePastedCloneUrl,
	resolveAddProjectPath,
} from '@t3tools/client-runtime/operations';
import { createBrowseNavigationCoordinator, filterFilesystemBrowseEntries, getFilesystemBrowsePath, getFilesystemBrowseTabCompletion } from '@t3tools/client-runtime/state/filesystem';
import { appendBrowsePathSegment, getBrowseDirectoryPath, hasTrailingPathSeparator, isExplicitRelativeProjectPath } from '@t3tools/client-runtime/state/projects';
import { resolvePastedPath } from '@t3tools/shared/path';

export type AddStep = 'sources' | 'folder' | 'name' | 'repository' | 'destination';
export type AddIcon = 'new' | 'folder-plus' | 'folder' | 'up' | 'link' | 'host';

export interface AddRow {
	readonly key: string;
	readonly icon: AddIcon;
	readonly title: string;
	readonly note: string;
	/** Why it cannot be picked; '' when it can. */
	readonly missing: string;
}

export interface AddView {
	readonly step: AddStep;
	readonly query: string;
	/** Counts the texts written for the reader, whose caret goes to the end. */
	readonly written: number;
	readonly placeholder: string;
	readonly summary: { readonly heading: string; readonly icon: AddIcon; readonly title: string; readonly note: string } | null;
	readonly heading: string;
	readonly rows: readonly AddRow[];
	/** The row the arrow keys or the pointer are on; '' for none. */
	readonly at: string;
	/** The row whose folder is being read before it is shown. */
	readonly pending: string;
	readonly isReading: boolean;
	/** What is said in place of rows. */
	readonly note: string;
	readonly submit: { readonly label: string; readonly needsModifier: boolean; readonly isReady: boolean } | null;
	/** Tab completes a folder's name instead of leaving the field. */
	readonly takesTab: boolean;
	/** What Enter does; '' where the button says it. */
	readonly enterDoes: string;
}

export interface Folder {
	readonly name: string;
	readonly fullPath: string;
}

export interface Listing {
	readonly path: string;
	readonly folders: readonly Folder[];
}

export interface CloneSource {
	readonly kind: AddProjectRemoteSource;
	readonly missing: string;
}

/** What the server says about adding projects. */
export interface AddFacts {
	readonly platform: string;
	readonly startFolder: string;
	/** Where projects made from a name go; '' when the server makes none. */
	readonly newRoot: string;
	readonly hasOwnerFolders: boolean;
	/** The folder `./` starts from; '' without an open project. */
	readonly openFolder: string;
	readonly sources: readonly CloneSource[];
}

export interface Repository {
	readonly name: string;
	readonly url: string;
	readonly remoteUrl: string;
}

export interface Problem {
	readonly title: string;
	readonly note: string;
}

export type Answer<T> = { readonly value: T } | { readonly problem: Problem };

/** The server, as this needs it. A `null` value was given up on. */
export interface AddHost {
	readonly facts: () => AddFacts;
	/** Null when there is no such folder, or it cannot be read. */
	readonly browse: (path: string) => Promise<Listing | null>;
	readonly find: (kind: AddProjectRemoteSource, repository: string) => Promise<Answer<Repository> | null>;
	/** Each opens the project when it is there, and answers whether it is. */
	readonly add: (path: string) => Promise<boolean>;
	readonly create: (name: string) => Promise<boolean>;
	readonly clone: (remoteUrl: string, path: string) => Promise<boolean>;
	readonly onProblem: (problem: Problem) => void;
}

interface Clone {
	readonly kind: AddProjectRemoteSource;
	readonly title: string;
	readonly note: string;
	readonly name: string | undefined;
	readonly remoteUrl: string;
}

const UP = 'up';
const PAGE = 200;
const NEW_PROJECT: AddRow = { key: 'name', icon: 'new', title: 'New project', note: 'Start a new Git repository from a name', missing: '' };
const LOCAL_FOLDER: AddRow = { key: 'folder', icon: 'folder-plus', title: 'Local folder', note: 'Browse a folder on disk', missing: '' };
const CLONE_NOTE = 'Clone from a remote URL';

/** With the rows nearly every server has, shown until this one answers. */
export const NO_ADD: AddView = {
	step: 'sources',
	query: '',
	written: 0,
	placeholder: 'Search...',
	summary: null,
	heading: 'Sources',
	rows: [
		NEW_PROJECT,
		LOCAL_FOLDER,
		{ key: 'url', icon: 'link', title: 'Git URL', note: CLONE_NOTE, missing: '' },
		{ key: 'github', icon: 'host', title: 'GitHub repository', note: 'Clone GitHub owner/repo', missing: '' },
	],
	at: '',
	pending: '',
	isReading: false,
	note: '',
	submit: null,
	takesTab: false,
	enterDoes: 'Select',
};

function isWindows(platform: string): boolean {
	return platform.startsWith('Win');
}

function sourceRows(facts: AddFacts): AddRow[] {
	const rows = [LOCAL_FOLDER];
	if (facts.newRoot !== '') rows.unshift(NEW_PROJECT);
	for (const { kind, missing } of facts.sources) {
		const label = addProjectRemoteSourceLabel(kind);
		rows.push(
			kind === 'url'
				? { key: kind, icon: 'link', title: label, note: CLONE_NOTE, missing }
				: { key: kind, icon: 'host', title: `${label} repository`, note: `Clone ${label} ${addProjectRemoteSourcePathHint(kind)}`, missing },
		);
	}
	return rows;
}

function matching(rows: readonly AddRow[], query: string): AddRow[] {
	const words = query.trim().toLowerCase().split(/\s+/);
	return rows.filter((row) => words.every((word) => `${row.title} ${row.note}`.toLowerCase().includes(word)));
}

export type AddSession = ReturnType<typeof openAddProject>;

export function openAddProject(host: AddHost, onView: (view: AddView) => void) {
	const listings = new Map<string, Listing | null>();
	const reading = new Map<string, Promise<void>>();
	const travel = createBrowseNavigationCoordinator();
	let step: AddStep = 'sources';
	let query = '';
	let written = 0;
	let at = '';
	let pending = '';
	let limit = PAGE;
	let source: AddProjectRemoteSource = 'url';
	let clone: Clone | null = null;
	let isBusy = false;
	let lookup = 0;
	let isOpen = true;

	/** Everything the present text leads to. */
	const look = () => {
		const facts = host.facts();
		const mayBrowse = step !== 'repository' && step !== 'name';
		const path = getFilesystemBrowsePath(query, facts.platform, mayBrowse);
		const isLost = isExplicitRelativeProjectPath(query.trim()) && facts.openFolder === '';
		const listing = listings.get(path.directoryPath);
		const all = listing?.folders ?? [];
		const pinned = clone === null || step !== 'destination' ? '' : getCloneDirectoryLeafName(clone.remoteUrl, facts.hasOwnerFolders, clone.name);
		const isSame = (one: string, other: string) => (isWindows(facts.platform) ? one.toLowerCase() === other.toLowerCase() : one === other);
		// The clone's own folder stays at the end of the path and filters nothing.
		const { visibleEntries, exactEntry } = filterFilesystemBrowseEntries(all, pinned !== '' && isSame(path.filterQuery, pinned) ? '' : path.filterQuery);
		const exact = pinned === '' ? exactEntry : (all.find((folder) => path.filterQuery !== '' && isSame(folder.name, path.filterQuery)) ?? null);
		return { facts, path, isBrowsing: path.isBrowsing, isLost, listing, isReading: path.isBrowsing && !isLost && listing === undefined, folders: visibleEntries, exact, pinned };
	};

	const rowsOf = (now: ReturnType<typeof look>): readonly AddRow[] => {
		if (step === 'repository') return [];
		if (step === 'name') return [{ key: 'existing', icon: 'folder-plus', title: 'Add existing project', note: 'Open a folder or clone a repository', missing: '' }];
		if (now.isBrowsing) {
			if (now.isLost) return [];
			const rows = now.folders.slice(0, limit).map((folder): AddRow => ({ key: `folder:${folder.fullPath}`, icon: 'folder', title: folder.name, note: '', missing: '' }));
			return now.path.canBrowseUp ? [{ key: UP, icon: 'up', title: '..', note: '', missing: '' }, ...rows] : rows;
		}
		return step === 'sources' ? matching(sourceRows(now.facts), query) : [];
	};

	/** What Tab does now; null leaves the key alone. */
	const tabOf = (now: ReturnType<typeof look>): { readonly name: string; readonly isComplete: boolean } | 'up' | 'wait' | null => {
		if (!now.isBrowsing || now.isLost) return null;
		if (at === UP) return 'up';
		const on = now.folders.find((folder) => `folder:${folder.fullPath}` === at);
		if (on) return { name: on.name, isComplete: true };
		const found = getFilesystemBrowseTabCompletion(now.folders, now.path.filterQuery);
		if (found && (found.isComplete || now.pinned === '')) return found;
		return now.isReading ? 'wait' : null;
	};

	const viewOf = (): AddView => {
		const now = look();
		const { facts, isBrowsing, isLost } = now;
		const rows = rowsOf(now);
		const isOnRow = at !== '';
		const text = query.trim();
		const makesFolder = isBrowsing && !isLost && !now.isReading && text !== '' && !isOnRow && (hasTrailingPathSeparator(query) ? !now.listing : now.exact === null);
		const base = { step, query, written, rows, at, pending, isReading: now.isReading, summary: null, heading: '', note: '', submit: null, takesTab: tabOf(now) !== null, enterDoes: 'Select', placeholder: 'Search...' };
		if (step === 'name') {
			return {
				...base,
				placeholder: 'Project name',
				summary: { heading: '', icon: 'new', title: text === '' ? 'New project' : text, note: text === '' ? `Goes in ${facts.newRoot}` : `Creates ${getNewProjectPathPreview(facts.newRoot, text)}` },
				submit: { label: isBusy ? 'Creating' : 'Create', needsModifier: isOnRow, isReady: text !== '' && !isBusy },
				enterDoes: isOnRow ? 'Select' : 'Create',
			};
		}
		if (step === 'repository') {
			const label = source === 'url' ? 'Continue' : 'Lookup';
			return {
				...base,
				placeholder: source === 'url' ? 'Enter Git clone URL' : `Enter ${addProjectRemoteSourceLabel(source)} repository (${addProjectRemoteSourcePathHint(source)})`,
				note: source === 'url' ? 'Enter a Git clone URL and press Enter to continue.' : 'Enter a repository path and press Enter to look it up.',
				submit: { label: isBusy ? 'Working' : label, needsModifier: false, isReady: text !== '' && !isBusy },
				enterDoes: label,
			};
		}
		const isCloning = step === 'destination' && clone !== null;
		const missing = rows.length > 0 || now.isReading ? '' : isLost ? (isCloning ? 'Choose a destination path and press Enter to clone.' : 'Relative paths require an active project.') : isBrowsing ? '' : 'No matching sources.';
		const label = isCloning ? (isBusy ? 'Cloning' : makesFolder ? 'Create & Clone' : 'Clone') : makesFolder ? 'Create & Add' : 'Add';
		return {
			...base,
			placeholder: isBrowsing ? 'Enter path (e.g. ~/projects/my-app)' : 'Search...',
			summary: isCloning && clone ? { heading: 'Repository', icon: clone.kind === 'url' ? 'link' : 'host', title: clone.title, note: clone.note } : null,
			heading: !isBrowsing ? (rows.length > 0 ? 'Sources' : '') : isLost ? '' : isCloning ? 'Select where to clone' : 'Directories',
			note: now.isReading ? 'Loading folders...' : missing,
			submit: isBrowsing ? { label, needsModifier: isOnRow, isReady: !isLost && !isBusy } : null,
			enterDoes: isBrowsing && !isLost && !isOnRow ? '' : 'Select',
		};
	};

	const tell = () => {
		if (isOpen) onView(viewOf());
	};

	const read = (path: string): Promise<void> => {
		const running = reading.get(path) ?? host.browse(path).then((listing) => {
			reading.delete(path);
			listings.set(path, listing);
			tell();
		});
		reading.set(path, running);
		return running;
	};
	/** Lists the folder the text is in; one seen before stays on screen while it is read again. */
	const follow = () => {
		const now = look();
		if (now.isBrowsing && !now.isLost) void read(now.path.directoryPath);
	};
	const write = (text: string) => {
		query = text;
		written += 1;
		at = '';
		limit = PAGE;
	};
	/** The next folder is read before it is shown, so the rows never blink. */
	const travelTo = async (row: string, path: string, arrive: () => void) => {
		pending = row;
		tell();
		await travel.run(
			async () => {
				if (!listings.get(path)) await read(path);
			},
			() => {
				pending = '';
				arrive();
				follow();
				tell();
			},
		);
	};
	const stay = () => {
		travel.invalidate();
		pending = '';
	};
	const goTo = (next: AddStep, text: string) => {
		step = next;
		write(text);
	};

	const back = (): boolean => {
		if (step === 'sources') return false;
		stay();
		lookup += 1;
		isBusy = false;
		clone = null;
		goTo('sources', '');
		tell();
		return true;
	};

	const enterFolder = (name: string, row: string) => {
		const { path, pinned, facts } = look();
		const next =
			pinned === ''
				? appendBrowsePathSegment(path.directoryPath, name)
				: getCloneDestinationBrowsePath({ browseDirectoryPath: path.directoryPath, selectedDirectoryName: name, cloneDirectoryName: pinned, caseSensitive: !isWindows(facts.platform) });
		return travelTo(row, getBrowseDirectoryPath(next), () => write(next));
	};
	const goUp = async () => {
		const { path, pinned } = look();
		const parent = path.parentPath;
		if (parent !== null) await travelTo(UP, parent, () => write(getCloneDestinationPath(parent, pinned)));
	};

	const pick = async (key: string): Promise<void> => {
		const row = rowsOf(look()).find((each) => each.key === key);
		if (!row || row.missing !== '' || isBusy) return;
		if (key === UP) return goUp();
		if (row.icon === 'folder') return enterFolder(row.title, key);
		if (key === 'folder') {
			const start = host.facts().startFolder;
			return travelTo(key, getBrowseDirectoryPath(start), () => goTo('folder', start));
		}
		stay();
		if (key === 'existing') return void back();
		if (key === 'name') goTo('name', '');
		else {
			source = row.key as AddProjectRemoteSource;
			goTo('repository', '');
		}
		tell();
	};

	const chooseDestination = (kind: AddProjectRemoteSource, typed: string, found: Repository | null) => {
		const remoteUrl = found?.remoteUrl ?? normalizePastedCloneUrl(typed);
		const { startFolder, hasOwnerFolders } = host.facts();
		clone = { kind, title: found?.name ?? typed, note: found?.url ?? remoteUrl, name: found?.name, remoteUrl };
		goTo('destination', getCloneDestinationPath(startFolder, getCloneDirectoryPath(remoteUrl, hasOwnerFolders, clone.name)));
		follow();
		tell();
	};
	const findRepository = async () => {
		const typed = query.trim();
		if (typed === '' || isBusy) return;
		if (source === 'url') return chooseDestination(source, typed, null);
		const unfinished = githubIncompleteOwnerRepositoryMessage(source, typed);
		if (unfinished !== null) return host.onProblem({ title: 'Repository name incomplete', note: unfinished });
		const mine = (lookup += 1);
		const kind = source;
		isBusy = true;
		tell();
		const found = await host.find(kind, typed);
		if (mine !== lookup) return;
		isBusy = false;
		if (found !== null && 'value' in found) return chooseDestination(kind, typed, found.value);
		if (found !== null) host.onProblem(found.problem);
		tell();
	};

	const during = async (work: Promise<boolean>) => {
		isBusy = true;
		tell();
		const isThere = await work;
		isBusy = false;
		tell();
		return isThere;
	};

	/** Answers whether the project is there, and the dialog is done. */
	const submit = async (): Promise<boolean> => {
		if (isBusy) return false;
		if (step === 'repository') {
			await findRepository();
			return false;
		}
		if (step === 'name') return query.trim() !== '' && during(host.create(query.trim()));
		const { isBrowsing, listing, exact, facts } = look();
		if (!isBrowsing) return false;
		const text = hasTrailingPathSeparator(query) ? (listing?.path ?? query.trim()) : (exact?.fullPath ?? query.trim());
		const resolved = resolveAddProjectPath({ rawPath: text, currentProjectCwd: facts.openFolder, platform: facts.platform });
		if (!resolved.ok) {
			host.onProblem({ title: step === 'destination' ? 'Clone failed' : 'Failed to add project', note: resolved.error });
			return false;
		}
		return during(step === 'destination' && clone !== null ? host.clone(clone.remoteUrl, resolved.path) : host.add(resolved.path));
	};

	return {
		tell,
		type(text: string) {
			stay();
			if (step === 'repository' && text !== query) {
				lookup += 1;
				isBusy = false;
			}
			const mayBrowse = step !== 'repository' && step !== 'name';
			const next = mayBrowse ? resolvePastedPath(query, text) : text;
			if (text === '' && (step === 'folder' || step === 'destination')) return void back();
			if (next !== text) write(next);
			query = next;
			at = '';
			limit = PAGE;
			follow();
			tell();
		},
		point(key: string) {
			if (at === key) return;
			at = key;
			tell();
		},
		move(by: 1 | -1): void {
			const now = look();
			const rows = rowsOf(now).filter((row) => row.missing === '');
			if (rows.length === 0) return;
			const from = rows.findIndex((row) => row.key === at);
			const isLast = from === rows.length - 1 && by === 1;
			if (isLast && now.isBrowsing && now.folders.length > limit) {
				limit += PAGE;
				return this.move(by);
			}
			at = rows.at(from === -1 && by === -1 ? -1 : (from + by) % rows.length)!.key;
			tell();
		},
		/** More of a long folder, once its end comes into view. */
		more() {
			if (look().folders.length <= limit) return;
			limit += PAGE;
			tell();
		},
		/** Enter: the row the reader is on, or what the text says. */
		async enter(hasModifier: boolean): Promise<boolean> {
			const now = look();
			if (at !== '' && !hasModifier) {
				await pick(at);
				return false;
			}
			if (now.isBrowsing || step !== 'sources') return submit();
			const [first] = rowsOf(now).filter((row) => row.missing === '');
			if (first) await pick(first.key);
			return false;
		},
		submit,
		pick,
		/** Tab completes a folder's name as a shell does. */
		complete(): void {
			const now = look();
			const tab = tabOf(now);
			if (tab === null || tab === 'wait') return;
			if (tab === 'up') return void goUp();
			if (tab.isComplete) {
				const folder = now.folders.find((each) => each.name === tab.name);
				return void enterFolder(tab.name, folder ? `folder:${folder.fullPath}` : '');
			}
			write(`${now.path.directoryPath}${tab.name}`);
			tell();
		},
		back,
		close() {
			isOpen = false;
			lookup += 1;
			stay();
		},
	};
}
