// What adding a project asks of the T3 server, and the one dialog that asks. After T3 Code's CommandPalette.tsx and useNewProject.ts (MIT).
import { findProjectByPath, inferProjectTitleFromPath } from '@t3tools/client-runtime/state/projects';
import { getLatestThreadForProject } from '@t3tools/client-runtime/state/thread-sort';
import {
	addProjectRemoteSourceProvider,
	buildAddProjectRemoteSourceReadiness,
	getAddProjectInitialQuery,
	getDefaultCloneUrl,
	sortAddProjectProviderSources,
} from '@t3tools/client-runtime/operations';
import { type AtomCommandResult, isAtomCommandInterrupted, runAtomCommand, selectEnvironmentQueryData, squashAtomCommandFailure } from '@t3tools/client-runtime/state/runtime';
import { thrownErrorMessage } from '@t3tools/client-runtime/errors';
import { scopeThreadShell } from '@t3tools/client-runtime/state/models';
import { ProjectId, type SourceControlDiscoveryResult } from '@t3tools/contracts';
import * as Option from 'effect/Option';
import { type AddFacts, type AddHost, type AddSession, type AddView, openAddProject, type Problem } from './add-project.ts';
import { connectedClient, randomUUID, readFresh, readKnown } from './t3-client.ts';

const PLATFORMS: Readonly<Record<string, string>> = { windows: 'Win32', darwin: 'MacIntel', linux: 'Linux' };
const PROJECT_WAIT = 3_000;

/** A project that is there now; `threadId` is the thread to go on with, '' for a new one. */
export interface AddedProject {
	readonly projectId: string;
	readonly threadId: string;
}

export interface AddStart {
	readonly origin: string;
	/** The project on the page; '' for none. */
	readonly openProject: string;
	readonly onView: (view: AddView) => void;
	readonly onProblem: (problem: Problem) => void;
	readonly onMade: (made: Problem & { readonly hasCommit: boolean }) => void;
	readonly onAdded: (project: AddedProject) => void;
}

// Kept here because a shared() store cannot hold a session.
let desk: AddSession | undefined;

export function startAddProject(start: AddStart): () => void {
	let isOpen = true;
	let mine: AddSession | undefined;
	void connectAdd(start).then((session) => {
		if (!isOpen) return session.close();
		mine = session;
		desk = session;
		session.tell();
	});
	return () => {
		isOpen = false;
		mine?.close();
		if (desk === mine) desk = undefined;
	};
}

export function addProjectSession(): AddSession | undefined {
	return desk;
}

async function connectAdd({ origin, openProject, onView, onProblem, onMade, onAdded }: AddStart): Promise<AddSession> {
	const { registry, shell, server, filesystem, sourceControl, projects, environmentId } = await connectedClient(origin);
	const discovery = sourceControl.discovery({ environmentId, input: {} });
	const snapshot = () => Option.getOrUndefined(registry.get(shell.stateValueAtom(environmentId)).snapshot);
	const failed = (title: string, result: AtomCommandResult<unknown, unknown>) => {
		if (result._tag === 'Success' || isAtomCommandInterrupted(result)) return;
		onProblem({ title, note: thrownErrorMessage(squashAtomCommandFailure(result)) ?? 'An error occurred.' });
	};
	/** The page of a new project reads what the shell says about it, but a slow shell does not hold it up for ever. */
	const settled = (projectId: string) =>
		new Promise<void>((resolve) => {
			const stop = registry.subscribe(shell.stateValueAtom(environmentId), () => {
				if (snapshot()?.projects.some((project) => project.id === projectId)) done();
			});
			const patience = setTimeout(() => done(), PROJECT_WAIT);
			const done = () => {
				clearTimeout(patience);
				stop();
				resolve();
			};
			if (snapshot()?.projects.some((project) => project.id === projectId)) done();
		});
	const arrive = async (projectId: string) => {
		await settled(projectId);
		onAdded({ projectId, threadId: '' });
		return true;
	};

	const facts = (): AddFacts => {
		const config = registry.get(server.configValueAtom(environmentId));
		const found: SourceControlDiscoveryResult | null = selectEnvironmentQueryData(registry.get(discovery)) ?? null;
		const readiness = buildAddProjectRemoteSourceReadiness(found);
		return {
			platform: PLATFORMS[config?.environment.platform.os ?? ''] ?? navigator.platform,
			startFolder: getAddProjectInitialQuery(config?.settings.addProjectBaseDirectory),
			newRoot: config?.newProjectsRoot ?? '',
			hasOwnerFolders: config?.settings.ghqCloneLayout === true,
			openFolder: snapshot()?.projects.find((project) => project.id === openProject)?.workspaceRoot ?? '',
			sources: [
				{ kind: 'url', missing: '' },
				...sortAddProjectProviderSources(readiness, config?.settings.offeredSourceControlProviders).map((kind) => ({ kind, missing: readiness(kind).ready ? '' : (readiness(kind).hint ?? 'This host is not set up on the server.') })),
			],
		};
	};

	const host: AddHost = {
		facts,
		onProblem,
		async browse(path) {
			const { openFolder } = facts();
			try {
				const { parentPath, entries } = await readFresh(registry, filesystem.browse({ environmentId, input: { partialPath: path, ...(openFolder === '' ? {} : { cwd: openFolder }) } }));
				return { path: parentPath, folders: entries };
			} catch {
				return null;
			}
		},
		async find(kind, repository) {
			const provider = addProjectRemoteSourceProvider(kind);
			if (provider === null) return null;
			try {
				const found = await readFresh(registry, sourceControl.repository({ environmentId, input: { provider, repository } }));
				return { value: { name: found.nameWithOwner, url: found.url, remoteUrl: getDefaultCloneUrl(found) } };
			} catch (error) {
				return { problem: { title: 'Repository lookup failed', note: thrownErrorMessage(error) ?? 'An error occurred.' } };
			}
		},
		async add(path) {
			const now = snapshot();
			const existing = findProjectByPath(now?.projects ?? [], path);
			if (existing) {
				if (existing.archivedAt != null) failed('Failed to unarchive project', await runAtomCommand(registry, projects.update, { environmentId, input: { projectId: existing.id, archived: false } }, { reportFailure: false }));
				const threads = (now?.threads ?? []).map((thread) => scopeThreadShell(environmentId, thread));
				const latest = getLatestThreadForProject(threads, existing.id, 'updated_at');
				onAdded({ projectId: existing.id, threadId: latest && latest.settledOverride !== 'settled' ? latest.id : '' });
				return true;
			}
			const projectId = ProjectId.make(randomUUID());
			const made = await runAtomCommand(
				registry,
				projects.create,
				{ environmentId, input: { projectId, title: inferProjectTitleFromPath(path), workspaceRoot: path, createWorkspaceRootIfMissing: true, defaultModelSelection: null } },
				{ reportFailure: false },
			);
			if (made._tag === 'Success') return arrive(projectId);
			failed('Failed to add project', made);
			return false;
		},
		async create(name) {
			const made = await runAtomCommand(registry, projects.createNew, { environmentId, input: { name } }, { reportFailure: false });
			if (made._tag !== 'Success') {
				failed('Could not create the project', made);
				return false;
			}
			const { projectId, workspaceRoot, commitError } = made.value;
			onMade(
				commitError === undefined
					? { title: `Created ${name}`, note: workspaceRoot, hasCommit: true }
					: { title: `Created ${name} without a first commit`, note: `${commitError} The project is in ${workspaceRoot}.`, hasCommit: false },
			);
			return arrive(projectId);
		},
		async clone(remoteUrl, path) {
			const begun = await runAtomCommand(
				registry,
				sourceControl.startProjectClone,
				{ environmentId, input: { projectId: ProjectId.make(randomUUID()), title: inferProjectTitleFromPath(path), createdAt: new Date().toISOString(), remoteUrl, destinationPath: path } },
				{ reportFailure: false },
			);
			if (begun._tag === 'Success') return arrive(begun.value.projectId);
			failed('Clone failed', begun);
			return false;
		},
	};
	const session = openAddProject(host, onView);
	void readKnown(registry, discovery).then(session.tell, session.tell);
	return session;
}
