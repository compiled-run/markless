// T3 Code's own client-runtime, built once per page in the browser: connection, atoms and commands.
import { ClientCapabilities, Persistence, PlatformConnectionSource } from '@t3tools/client-runtime/platform';
import { TokenStore } from '@t3tools/client-runtime/authorization';
import { DpopProof, ManagedRelay } from '@t3tools/client-runtime/relay';
import {
	Connection,
	ConnectionBlockedError,
	Connectivity as ConnectionConnectivity,
	CredentialStore,
	ProfileStore,
	PrimaryConnectionRegistration,
	PrimaryConnectionTarget,
	Wakeups,
} from '@t3tools/client-runtime/connection';
import { thrownErrorMessage } from '@t3tools/client-runtime/errors';
import { fetchRemoteEnvironmentDescriptor } from '@t3tools/client-runtime/environment';
import { layerRemoteHttpClient, makeEnvironmentHttpApiClient } from '@t3tools/client-runtime/rpc';
import * as ClientState from '@t3tools/client-runtime/state/client-state';
import { createEnvironmentCatalogAtoms, enabledEnvironmentIds } from '@t3tools/client-runtime/state/connections';
import { turnItemDetailRevision, turnItemNeedsDetailFetch } from '@t3tools/client-runtime/work-log/item-detail';
import { toServerClock } from '@t3tools/client-runtime/clock';
import { type HeldWorktreeSetup, holdWorktreeSetupSnapshot, resolveVisibleWorktreeSetup, worktreeSetupAgentStarted } from '@t3tools/client-runtime/worktree-setup';
import { createThreadFeedCache } from '@t3tools/client-runtime/work-log/thread-feed';
import { createOrchestrationEnvironmentAtoms } from '@t3tools/client-runtime/state/orchestration';
import { createEnvironmentSessionAtoms } from '@t3tools/client-runtime/state/session';
import { resolveThreadProviderStack, scopeThreadShell } from '@t3tools/client-runtime/state/models';
import { createEnvironmentProjectAtoms, createProjectEnvironmentAtoms, isScratchProject } from '@t3tools/client-runtime/state/projects';
import { runAtomCommand, selectEnvironmentQueryData, squashAtomCommandFailure } from '@t3tools/client-runtime/state/runtime';
import { createFilesystemEnvironmentAtoms } from '@t3tools/client-runtime/state/filesystem';
import { createInboxReturnTracker } from '@t3tools/client-runtime/state/thread-inbox';
import { partitionThreadList } from '@t3tools/client-runtime/state/thread-list';
import { getThreadSortTimestamp } from '@t3tools/client-runtime/state/thread-sort';
import { appThreadOpens } from '@t3tools/client-runtime/state/thread-search';
import { createThreadVisitTracker } from '@t3tools/client-runtime/state/thread-visits';
import { createReviewEnvironmentAtoms } from '@t3tools/client-runtime/state/review';
import { createServerEnvironmentAtoms } from '@t3tools/client-runtime/state/server';
import { createSourceControlEnvironmentAtoms } from '@t3tools/client-runtime/state/source-control';
import { createVcsActionManager, createVcsEnvironmentAtoms, createVcsStatusRevalidationAtomFamily } from '@t3tools/client-runtime/state/vcs';
import {
	createEnvironmentShellAtoms,
	EnvironmentShells,
	ShellSnapshotLoader,
} from '@t3tools/client-runtime/state/shell';
import {
	BoundedThreadSnapshotLoader,
	createEnvironmentThreadStateAtoms,
	createThreadEnvironmentAtoms,
	createThreadFamilyAtoms,
	type EnvironmentThreadState,
	ThreadHistoryController,
	threadErrorText,
} from '@t3tools/client-runtime/state/threads';
import {
	AuthSettingsWriteScope,
	DEFAULT_PROVIDER_INTERACTION_MODE,
	type EnvironmentId,
	type EnvironmentMachineKind,
	MessageId,
	type OrchestrationV2ThreadProjection,
	type OrchestrationV2TurnItem,
	ProviderInstanceId,
	resolveEnvironmentMachineKind,
	type RunId,
	type RuntimeMode,
	sessionGrantsScope,
	ThreadId,
} from '@t3tools/contracts';
import { RelayWebClientId } from '@t3tools/contracts/relay';
import * as Context from 'effect/Context';
import * as DateTime from 'effect/DateTime';
import * as Digest from 'effect/crypto/Digest';
import * as SecureRandom from 'effect/crypto/SecureRandom';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Option from 'effect/Option';
import * as Stream from 'effect/Stream';
import { FetchHttpClient } from 'effect/http';
import { AsyncResult, Atom, AtomRegistry } from 'effect/reactivity';
import * as Socket from 'effect/socket/Socket';
import { initializeGT } from 'gt-i18n';
import type { ConnectionPhase } from './agent-chat.tsrx';
import { type ThreadSync, threadSync } from './thread-sync.ts';
import { commentRecord, type LineComment, withComments } from './line-comments.ts';
import { quoteRecord, type TerminalQuote, withQuotes } from './terminal-quotes.ts';
import { codeReader } from './code-blocks.ts';
import { markdownReader } from './markdown.ts';
import type { ModelChoice, ProviderRow } from './models.ts';
import { type Problem, runProblem } from './problem.ts';
import { pendingWork, type PendingWork } from './requests.ts';
import { arrivals, hasBegun, isDelivered, sentComments, type SentMessage, type TimelineEntry, timelineOf } from './timeline.ts';
import { later } from './later.ts';
import type { SendPlace } from './new-place.ts';
import { isStillStarting, startingState, type StartingThread } from './starting-thread.ts';
import { type SetupView, setupView } from './worktree-setup.ts';
import { markTime, threadMark, type ThreadMark } from './thread-mark.ts';

// T3's client writes its errors through this library and throws, unseen, before it is set up.
void initializeGT({ defaultLocale: 'en', locales: ['en'] });

/** A v4 UUID, as T3 Code's web app makes one: `crypto.randomUUID` exists only in a secure context, so not over plain HTTP on the LAN. */
export function randomUUID(): string {
	const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6]! & 0x0f) | 0x40;
	bytes[8] = (bytes[8]! & 0x3f) | 0x80;
	const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface ProjectRow {
	readonly id: string;
	readonly title: string;
	/** The server's own folder, for threads that belong to no project. */
	readonly isScratch: boolean;
}

export interface ThreadRow {
	readonly id: string;
	readonly projectId: string;
	readonly projectTitle: string;
	/** The agent it talks to. */
	readonly instanceId: string;
	readonly title: string;
	/** What the agent is doing there, and since when. */
	readonly mark: ThreadMark;
	readonly time: string;
}

function onReturn(listener: () => void): () => void {
	const onVisible = () => {
		if (document.visibilityState === 'visible') listener();
	};
	window.addEventListener('focus', listener);
	document.addEventListener('visibilitychange', onVisible);
	return () => {
		window.removeEventListener('focus', listener);
		document.removeEventListener('visibilitychange', onVisible);
	};
}

function isWatched(): boolean {
	return document.visibilityState === 'visible' && document.hasFocus();
}

function onAttention(listener: () => void): () => void {
	const events = [[window, 'focus'], [window, 'blur'], [document, 'visibilitychange']] as const;
	for (const [target, name] of events) target.addEventListener(name, listener);
	return () => {
		for (const [target, name] of events) target.removeEventListener(name, listener);
	};
}

function makeT3Client(origin: string) {
	const wsUrl = new URL(origin);
	wsUrl.protocol = wsUrl.protocol === 'https:' ? 'wss:' : 'ws:';

	const unsupported = (feature: string) =>
		new ConnectionBlockedError({ reason: 'unsupported', detail: `${feature} is not available in agent-chat.` });

	const layerCapabilities = Layer.succeedContext(
		Context.make(
			ClientCapabilities.CloudSession,
			ClientCapabilities.CloudSession.of({
				identity: Effect.succeed(Option.none()),
				clerkToken: Effect.fail(unsupported('T3 Connect')),
			}),
		).pipe(
			Context.add(
				ClientCapabilities.PrimaryEnvironmentAuth,
				ClientCapabilities.PrimaryEnvironmentAuth.of({ bearerToken: Effect.succeedNone }),
			),
			Context.add(ClientCapabilities.AnalyticsDevice, { id: Effect.succeedNone }),
			Context.add(
				ClientCapabilities.RelayDeviceIdentity,
				ClientCapabilities.RelayDeviceIdentity.of({ deviceId: Effect.succeedNone }),
			),
			Context.add(
				ClientCapabilities.ClientPresentation,
				ClientCapabilities.ClientPresentation.of({
					metadata: { label: 'agent-chat', deviceType: 'desktop', os: 'web', surface: 'web' },
				}),
			),
			Context.add(
				ClientCapabilities.SshEnvironmentGateway,
				ClientCapabilities.SshEnvironmentGateway.of({
					provision: () => Effect.fail(unsupported('SSH')),
					prepare: () => Effect.fail(unsupported('SSH')),
					disconnect: () => Effect.void,
				}),
			),
		),
	);

	const layerPrimarySource = Layer.effect(
		PlatformConnectionSource.PlatformConnectionSource,
		Effect.gen(function* () {
			const descriptor = yield* fetchRemoteEnvironmentDescriptor({ httpBaseUrl: origin }).pipe(Effect.orDie);
			const registration = new PrimaryConnectionRegistration({
				target: new PrimaryConnectionTarget({
					environmentId: descriptor.environmentId,
					label: descriptor.label,
					httpBaseUrl: origin,
					wsBaseUrl: wsUrl.origin,
				}),
			});
			return PlatformConnectionSource.PlatformConnectionSource.of({
				registrations: Stream.succeed([registration]),
			});
		}),
	);

	const layerHttp = Layer.merge(
		layerRemoteHttpClient((input, init) => globalThis.fetch(input, init)),
		Layer.succeed(FetchHttpClient.RequestInit, { credentials: 'include' }),
	);

	// One same-origin environment signed in by cookie: nothing is saved between page loads, and the relay is off.
	const layerStores = Layer.mergeAll(
		Layer.succeed(
			Persistence.ConnectionTargetStore,
			Persistence.ConnectionTargetStore.of({
				list: Effect.succeed([]),
				listDisabled: Effect.succeed([]),
				listRemoved: Effect.succeed([]),
				listPinned: Effect.succeed([]),
				listLastConnectedRoutes: Effect.succeed(new Map()),
			}),
		),
		Layer.succeed(
			Persistence.ConnectionRegistrationStore,
			Persistence.ConnectionRegistrationStore.of({
				register: () => Effect.void,
				setRoutes: () => Effect.void,
				remove: () => Effect.void,
				setEnabled: () => Effect.void,
				forgetRemoved: Effect.void,
				setPinned: () => Effect.void,
				setLastConnectedRoute: () => Effect.void,
			}),
		),
		Layer.succeed(
			Persistence.EnvironmentCacheStore,
			Persistence.EnvironmentCacheStore.of({
				loadShell: () => Effect.succeedNone,
				saveShell: () => Effect.void,
				loadThread: () => Effect.succeedNone,
				saveThread: () => Effect.void,
				removeThread: () => Effect.void,
				loadServerConfig: () => Effect.succeedNone,
				saveServerConfig: () => Effect.void,
				loadVcsRefs: () => Effect.succeedNone,
				saveVcsRefs: () => Effect.void,
				removeVcsRefs: () => Effect.void,
				clearVcsRefs: () => Effect.void,
				clear: () => Effect.void,
			}),
		),
		Layer.succeed(
			TokenStore.RemoteDpopAccessTokenStore,
			TokenStore.make({
				get: () => Effect.succeedNone,
				put: () => Effect.void,
				remove: () => Effect.void,
			}),
		),
		Layer.succeed(
			ProfileStore.ConnectionProfileStore,
			ProfileStore.make({ get: () => Effect.succeedNone, put: () => Effect.void, remove: () => Effect.void }),
		),
		Layer.succeed(
			CredentialStore.ConnectionCredentialStore,
			CredentialStore.make({ get: () => Effect.succeedNone, put: () => Effect.void, remove: () => Effect.void }),
		),
	);

	const layerRelay = ManagedRelay.layer({ relayUrl: 'http://relay.invalid', clientId: RelayWebClientId }).pipe(
		Layer.provideMerge(
			DpopProof.layerSigner({
				keyStore: 'indexed-db',
				loadOrCreateKey: Effect.fail(unsupported('T3 Connect')),
			}),
		),
	);

	const layerCrypto = Layer.mergeAll(Digest.layerWebCrypto, SecureRandom.layerWebCrypto);

	const layerHost = Layer.mergeAll(
		layerStores,
		layerRelay,
		layerCapabilities,
		layerPrimarySource,
		ConnectionConnectivity.layer({ status: Effect.succeed('online'), changes: Stream.never }),
		Wakeups.layer({ changes: Stream.never }),
		Socket.layerWebSocketConstructorGlobal,
	).pipe(Layer.provideMerge(Layer.mergeAll(layerHttp, layerCrypto)));

	const layerConnection = ClientState.layer().pipe(
		Layer.provideMerge(Layer.mergeAll(ShellSnapshotLoader.layer, BoundedThreadSnapshotLoader.layer, ThreadHistoryController.layer)),
		Layer.provideMerge(Connection.layerWithOptions({ pingInterval: '10 seconds' })),
		Layer.provideMerge(layerHost),
	);

	const runtime = Atom.runtime(layerConnection);
	const registry = AtomRegistry.make();
	const catalog = createEnvironmentCatalogAtoms(runtime);
	const shell = createEnvironmentShellAtoms(runtime);
	const servedThreads = createEnvironmentThreadStateAtoms(runtime);
	const startedHere = new Map<ThreadId, Atom.Atom<AsyncResult.AsyncResult<EnvironmentThreadState, unknown>>>();
	const threadState = {
		stateAtom: (environmentId: EnvironmentId, threadId: ThreadId): Atom.Atom<AsyncResult.AsyncResult<EnvironmentThreadState, unknown>> =>
			startedHere.get(threadId) ?? servedThreads.stateAtom(environmentId, threadId),
	};
	/** Shows a thread before the server has it; `known` hands over to the server's own copy as soon as that arrives. */
	const beginThread = (environmentId: EnvironmentId, thread: StartingThread) => {
		const isKnown = Atom.keepAlive(Atom.make(false));
		const begun = AsyncResult.success(startingState(thread));
		startedHere.set(thread.id, Atom.make((get) => {
			if (!get(isKnown)) return begun;
			const served = get(servedThreads.stateAtom(environmentId, thread.id));
			return served._tag === 'Success' && !isStillStarting(served.value) ? served : begun;
		}));
		return { known: () => registry.set(isKnown, true), refused: () => startedHere.delete(thread.id) };
	};
	const families = createThreadFamilyAtoms(runtime, shell.stateAtom);
	const orchestration = createOrchestrationEnvironmentAtoms(runtime, { shellState: shell.stateValueAtom });
	const commands = createThreadEnvironmentAtoms(runtime, families.snapshotAtom, shell.commandHistoryAtom);
	const session = createEnvironmentSessionAtoms(runtime);
	const server = createServerEnvironmentAtoms(runtime, {
		initialConfigValueAtom: session.initialConfigValueAtom,
		omitRefreshedProviders: true,
	});
	const { projectAtom } = createEnvironmentProjectAtoms({
		catalogValueAtom: catalog.catalogValueAtom,
		snapshotAtom: families.snapshotAtom,
		serverConfigValueAtom: server.configValueAtom,
	});
	const projects = createProjectEnvironmentAtoms(runtime, { projectAtom });
	const threadShell = Atom.family((key: string) => {
		const { environmentId, threadId } = JSON.parse(key) as { environmentId: EnvironmentId; threadId: string };
		return Atom.make((get) => {
			const thread = Option.getOrUndefined(get(shell.stateValueAtom(environmentId)).snapshot)?.threads.find((each) => each.id === threadId);
			return thread === undefined ? null : scopeThreadShell(environmentId, thread);
		});
	});
	/** While mounted, tells the server the reader sees this thread, so its finished work is not marked new. */
	const visits = createThreadVisitTracker({
		threadOpens: appThreadOpens,
		threadShellAtom: ({ environmentId, threadId }) => threadShell(JSON.stringify({ environmentId, threadId })),
		sessionGenerationAtom: catalog.sessionGenerationAtom,
		visit: commands.visit,
		viewingAtom: Atom.make((get) => {
			get.addFinalizer(onAttention(() => get.setSelf(isWatched())));
			return isWatched();
		}),
	});
	const review = createReviewEnvironmentAtoms(runtime);
	const vcs = createVcsEnvironmentAtoms(runtime);
	const gitActions = createVcsActionManager(runtime);
	const sourceControl = createSourceControlEnvironmentAtoms(runtime);
	const filesystem = createFilesystemEnvironmentAtoms(runtime);
	/** Reads a folder's status again when its reader comes back to the window from another app. */
	const statusOnReturn = createVcsStatusRevalidationAtomFamily({
		refreshStatus: vcs.refreshStatus,
		makeInput: (cwd) => ({ cwd, omitResult: true }),
		subscribeWake: onReturn,
		wakeDebounceMs: 250,
	});
	return { runtime, registry, catalog, shell, threadState, beginThread, commands, orchestration, session, server, review, vcs, gitActions, sourceControl, filesystem, statusOnReturn, projects, visits };
}

type T3Client = ReturnType<typeof makeT3Client>;
const clients = new Map<string, T3Client>();
/** The client for the T3 server at `origin` (the page's own origin on the web, app.json "origin" on a phone). */
function t3(origin: string): T3Client {
	let client = clients.get(origin);
	if (!client) clients.set(origin, (client = makeT3Client(origin)));
	return client;
}

function environmentReady(origin: string, onEnvironment: (environmentId: EnvironmentId) => void): () => void {
	const { registry, catalog } = t3(origin);
	let seen: EnvironmentId | undefined;
	return registry.subscribe(
		catalog.catalogValueAtom,
		(value) => {
			if (seen !== undefined) return;
			for (const environmentId of enabledEnvironmentIds(value)) {
				seen = environmentId;
				onEnvironment(environmentId);
				return;
			}
		},
		{ immediate: true },
	);
}

export function threadPath(threadId: string): string {
	return `/thread/${encodeURIComponent(threadId)}`;
}

export function projectTitle(projects: readonly ProjectRow[], projectId: string): string {
	return projects.find((project) => project.id === projectId)?.title ?? '';
}

export function matchingThreads(threads: readonly ThreadRow[], query: string): ThreadRow[] {
	const needle = query.trim().toLowerCase();
	return needle === '' ? [...threads] : threads.filter((thread) => thread.title.toLowerCase().includes(needle));
}

/** The threads that match `query`, each with its agent's mark. */
export function threadRows(threads: readonly ThreadRow[], providers: readonly ProviderRow[], query: string): (ThreadRow & Agent)[] {
	return matchingThreads(threads, query).map((thread) => {
		const provider = providers.find((each) => each.id === thread.instanceId);
		return { ...thread, agent: provider?.name ?? '', initials: provider?.initials ?? '', accent: provider?.accent ?? '' };
	});
}

interface Agent {
	/** '' while the server's agents are not known. */
	readonly agent: string;
	readonly initials: string;
	readonly accent: string;
}

/** What the thread list says instead of rows; '' while it has some, or when the connection failed, which is said elsewhere. */
export function threadListNote(shown: number, projects: number, connection: ConnectionPhase, query: string): string {
	if (shown > 0 || connection === 'failed') return '';
	if (connection !== 'live') return 'Loading threads...';
	if (query.trim() !== '') return 'No threads found';
	return projects === 0 ? 'No projects yet' : 'No threads yet';
}

export function newThreadPath(projectId: string): string {
	return projectId === '' ? '/new' : `/new/${encodeURIComponent(projectId)}`;
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export async function exchangePairingToken(origin: string, token: string): Promise<{ readonly authenticated: boolean; readonly error: string }> {
	const exchange = Effect.gen(function* () {
		const api = yield* makeEnvironmentHttpApiClient(`${origin}/`);
		return yield* api.auth.browserSession({ payload: { credential: token.trim() } });
	}).pipe(
		Effect.provide(
			Layer.merge(
				layerRemoteHttpClient((input, init) => globalThis.fetch(input, init)),
				Layer.succeed(FetchHttpClient.RequestInit, { credentials: 'include' }),
			),
		),
	);
	try {
		const result = await Effect.runPromise(exchange);
		return { authenticated: result.authenticated, error: '' };
	} catch (error) {
		return { authenticated: false, error: /invalid_credential/.test(messageOf(error)) ? 'Invalid pairing token. Check the token and try again.' : messageOf(error) };
	}
}

export interface ShellView {
	readonly status: 'connecting' | 'live' | 'failed';
	readonly error: string;
	readonly projects: ProjectRow[];
	readonly threads: ThreadRow[];
	/** The computer the server runs on. */
	readonly environment: string;
	readonly machine: EnvironmentMachineKind;
	/** The server keeps a folder for threads without a project. */
	readonly offersScratch: boolean;
}

export function isScratchFolder(project: Parameters<typeof isScratchProject>[0], config: { readonly scratchWorkspaceRoot?: string | null } | null): boolean {
	return isScratchProject(project, config?.scratchWorkspaceRoot ?? null);
}

/** T3's order: the project someone last wrote in comes first. */
function byLastUse<T extends { readonly id: string; readonly title: string; readonly updatedAt: string }>(projects: readonly T[], threads: ReturnType<typeof scopeThreadShell>[]): T[] {
	const lastUse = new Map<string, number>();
	for (const thread of threads) {
		if (thread.archivedAt === null) lastUse.set(thread.projectId, Math.max(lastUse.get(thread.projectId) ?? 0, getThreadSortTimestamp(thread, 'updated_at')));
	}
	const usedAt = (project: T) => lastUse.get(project.id) ?? Date.parse(project.updatedAt);
	return [...projects].sort((a, b) => usedAt(b) - usedAt(a) || a.title.localeCompare(b.title));
}

const inboxReturns = createInboxReturnTracker();

/** T3's order, a thread goes to the top when its agent is done, with the running ones above instead of in a section that opens. */
function listOrder(threads: ReturnType<typeof scopeThreadShell>[], now: number) {
	const { isWorking, returnedAt } = inboxReturns.observe(threads);
	const list = partitionThreadList({ threads, now: new Date(now).toISOString(), workingShelfEnabled: true, isWorking, inboxReturnAt: returnedAt });
	return [...list.pinnedThreads, ...list.workingThreads, ...list.activeThreads, ...list.snoozedThreads, ...list.settledThreads];
}

export function watchShell(origin: string, onShell: (view: ShellView) => void): void {
	const { registry, shell, catalog, server } = t3(origin);
	let shown: ShellView | null = null;
	const tellTime = () => {
		if (shown === null) return;
		const now = Date.now();
		const threads = shown.threads.map((thread) => {
			const time = markTime(thread.mark, now);
			return time === thread.time ? thread : { ...thread, time };
		});
		if (threads.some((thread, at) => thread !== shown?.threads[at])) {
			shown = { ...shown, threads };
			onShell(shown);
		}
		const nextSecond = threads.filter((thread) => thread.mark.since > 0 && thread.mark.tone !== 'resting').map((thread) => 1000 - (Math.max(0, now - thread.mark.since) % 1000));
		later('sidebar-times', Math.min(30_000, ...nextSecond), tellTime);
	};
	environmentReady(origin, (environmentId) => {
		registry.subscribe(
			catalog.stateAtom(environmentId),
			(result) => {
				if (result._tag === 'Failure') onShell({ status: 'failed', error: 'The connection to the server could not start.', projects: [], threads: [], environment: '', machine: 'server', offersScratch: false });
			},
			{ immediate: true },
		);
		const answered = Atom.make((get) => ({ value: get(shell.stateValueAtom(environmentId)), config: get(server.configValueAtom(environmentId)) }));
		const tell = ({ value, config }: Atom.Type<typeof answered>) => {
			const error = Option.match(value.error, { onNone: () => '', onSome: (failure) => EnvironmentShells.shellErrorText(failure) });
			const snapshot = Option.getOrUndefined(value.snapshot);
			const now = Date.now();
			const scratchRoot = config?.scratchWorkspaceRoot ?? null;
			const threads = (snapshot?.threads ?? []).map((thread) => scopeThreadShell(environmentId, thread));
			const projects = byLastUse(snapshot?.projects ?? [], threads).map((project) => ({ id: project.id, title: project.title, isScratch: isScratchFolder(project, config) }));
			shown = {
				status: error !== '' ? 'failed' : value.status === 'live' ? 'live' : 'connecting',
				error,
				projects,
				environment: registry.get(catalog.catalogValueAtom).entries.get(environmentId)?.target.label ?? '',
				machine: resolveEnvironmentMachineKind(config),
				offersScratch: scratchRoot !== null,
				threads: listOrder(threads, now).map((thread) => {
					const mark = threadMark(thread);
					return {
						id: thread.id,
						projectId: thread.projectId,
						projectTitle: projects.find((project) => project.id === thread.projectId)?.title ?? '',
						instanceId: resolveThreadProviderStack(thread).at(-1) ?? '',
						title: thread.title,
						mark,
						time: markTime(mark, now),
					};
				}),
			};
			onShell(shown);
			tellTime();
		};
		inboxReturns.subscribe(() => tell(registry.get(answered)));
		registry.subscribe(
			answered,
			tell,
			{ immediate: true },
		);
	});
}

export interface ThreadView extends PendingWork {
	readonly problem: Problem;
	readonly title: string;
	readonly projectId: string;
	/** The name of its own worktree; '' while it works in the project's folder. */
	readonly worktree: string;
	readonly access: RuntimeMode;
	readonly model: ModelChoice;
	readonly timeline: TimelineEntry[];
	/** The worktree being made for it, while there is something to tell. */
	readonly setup: SetupView | null;
}

let openRuns: ReadonlySet<RunId> = new Set();
/** Work rows whose steps or details are shown, by the feed's own ids. */
let openRows: ReadonlySet<string> = new Set();
/** A message on its way, shown at once; the server's own copy takes its place under the same id. */
let sending: SentMessage | null = null;
/** The thread whose worktree is being made for a message sent here, before the server lists it. */
let settingUp = '';
/** Why the thread begun last was refused; '' once the server has it. */
let started: Promise<string> = Promise.resolve('');
let reemit: () => void = () => {};
let closeOpenThread: () => void = () => {};

/** Shows the open thread again after something it is written with has changed. */
export function redrawThread(): void {
	reemit();
}

/** Opens or closes a settled run's "Worked for" fold in the open thread. */
export function toggleRun(runId: string): void {
	openRuns = toggled(openRuns, runId as RunId);
	reemit();
}

/** Shows or hides the steps of a work row, or the details of one step. */
export function toggleRow(rowId: string): void {
	openRows = toggled(openRows, rowId);
	reemit();
}

// A new set each time: the feed compares it with the one of its last answer.
function toggled<T>(open: ReadonlySet<T>, id: T): ReadonlySet<T> {
	const next = new Set(open);
	if (!next.delete(id)) next.add(id);
	return next;
}

// One thread is open at a time: watching another ends the first.
// The thread snapshot leaves settled tool bodies out; T3's own item-detail rules say which to fetch with getTurnItem.
export function watchThread(origin: string, threadId: string, onThread: (view: ThreadView) => void, onSync: (sync: ThreadSync) => void): void {
	closeOpenThread();
	const { registry, threadState, orchestration, server, session, vcs, visits } = t3(origin);
	const stops: (() => void)[] = [];
	let mayRemember = false;
	const details = new Map<string, OrchestrationV2TurnItem>();
	const requested = new Set<string>();
	const cache = createThreadFeedCache();
	const arriving = arrivals();
	const readMarkdown = markdownReader();
	const readTyped = markdownReader('user');
	const code = codeReader(() => reemit === emit && emit());
	let latest: OrchestrationV2ThreadProjection | undefined;
	let environment: EnvironmentId | undefined;
	let heldSetup: HeldWorktreeSetup | null = null;
	let isSetupFollowed = false;
	const emit = () => {
		if (latest === undefined || environment === undefined) return;
		if (sending?.threadId === threadId && isDelivered(sending, latest)) sending = null;
		const providers = registry.get(server.configValueAtom(environment))?.providers ?? [];
		const clockAhead = toServerClock(environment, 0);
		const userMessages = latest.visibleTurnItems.flatMap(({ item }) => (item.type === 'user_message' ? [{ id: item.messageId as string, createdAt: DateTime.formatIso(item.startedAt ?? item.updatedAt) }] : []));
		if (sending?.threadId === threadId && !userMessages.some((message) => message.id === sending!.id)) userMessages.push({ id: sending.id, createdAt: new Date(sending.at + clockAhead).toISOString() });
		const setup = resolveVisibleWorktreeSetup({ live: heldSetup?.snapshot ?? null, recorded: null, runs: latest.runs, userMessages });
		onThread({
			title: latest.thread.title,
			projectId: latest.thread.projectId,
			worktree: latest.thread.worktreePath?.split(/[\\/]/).findLast(Boolean) ?? '',
			access: latest.thread.runtimeMode,
			model: {
				instanceId: latest.thread.modelSelection.instanceId,
				model: latest.thread.modelSelection.model,
				options: latest.thread.modelSelection.options ?? [],
			},
			timeline: timelineOf({
				projection: latest,
				details,
				openRuns,
				openRows,
				sending: sending?.threadId === threadId ? sending : null,
				setup,
				isMakingWorktree: settingUp === threadId && sending?.threadId === threadId,
				providers,
				folder: threadFolder(origin, environment, threadId),
				clockAhead,
				cache,
				arrivals: arriving,
				readMarkdown,
				readTyped,
				code,
			}),
			setup: setup === null ? null : setupView(setup, worktreeSetupAgentStarted(setup) && hasBegun(latest, providers), clockAhead, threadFolder(origin, environment, threadId) ?? ''),
			problem: runProblem(latest),
			...pendingWork(latest, mayRemember),
		});
	};
	openRuns = new Set();
	openRows = new Set();
	reemit = emit;
	stops.push(code.close);
	const followSetup = (environmentId: EnvironmentId) => {
		isSetupFollowed = true;
		stops.push(registry.subscribe(vcs.worktreeSetup({ environmentId, input: { threadId: ThreadId.make(threadId) } }), (answer) => {
			if (answer._tag !== 'Success') return;
			const next = holdWorktreeSetupSnapshot(heldSetup, answer.value);
			if (next === heldSetup) return;
			heldSetup = next;
			emit();
		}, { immediate: true }));
	};
	const watch = (environmentId: EnvironmentId) => {
		environment = environmentId;
		stops.push(registry.mount(visits({ environmentId, threadId: ThreadId.make(threadId) })));
		// Followed with the thread, as in T3: status arriving after the Changes panel opened would start its file list again.
		const folder = threadFolderAtom(origin, environmentId, threadId);
		stops.push(registry.mount(Atom.make((get) => {
			const cwd = get(folder);
			return cwd === null ? null : get(vcs.status({ environmentId, input: { cwd } }));
		})));
		stops.push(registry.subscribe(
			session.sessionStateAtom(environmentId),
			(result) => {
				const granted = result._tag === 'Success' && sessionGrantsScope(result.value, AuthSettingsWriteScope);
				if (granted === mayRemember) return;
				mayRemember = granted;
				emit();
			},
			{ immediate: true },
		));
		stops.push(registry.subscribe(
			threadState.stateAtom(environmentId, ThreadId.make(threadId)),
			(result) => {
				if (result._tag !== 'Success') return;
				const error = Option.match(result.value.error, { onNone: () => '', onSome: (failure) => threadErrorText(failure) });
				onSync(threadSync(result.value.status, Option.isSome(result.value.data), error));
				const projection = Option.getOrUndefined(result.value.data);
				if (projection === undefined) return;
				latest = projection;
				if (!isSetupFollowed && (settingUp === threadId || projection.thread.worktreePath !== null || projection.runs.some((run) => run.status === 'preparing'))) followSetup(environmentId);
				for (const { item } of projection.visibleTurnItems) {
					if (!turnItemNeedsDetailFetch(item) || requested.has(item.id)) continue;
					requested.add(item.id);
					stops.push(registry.subscribe(
						orchestration.turnItem({ environmentId, input: { threadId: ThreadId.make(threadId), itemId: item.id, revision: turnItemDetailRevision(item) } }),
						(answer) => {
							const full = selectEnvironmentQueryData(answer)?.item;
							if (full == null) return;
							details.set(item.id, full);
							emit();
						},
						{ immediate: true },
					));
				}
				emit();
			},
			{ immediate: true },
		));
	};
	stops.push(environmentReady(origin, watch));
	closeOpenThread = () => {
		for (const stop of stops) stop();
	};
}

/** Keeps a thread's content arriving until the answer is called, so a press finds it there. */
export function holdThread(origin: string, threadId: string): () => void {
	const { registry, threadState } = t3(origin);
	const stops: (() => void)[] = [];
	stops.push(environmentReady(origin, (environmentId) => stops.push(registry.mount(threadState.stateAtom(environmentId, ThreadId.make(threadId))))));
	return () => {
		for (const stop of stops) stop();
	};
}

/** The client's registry and commands once its environment is known. */
export async function connectedClient(origin: string) {
	const client = t3(origin);
	const environmentId = await new Promise<EnvironmentId>((resolve) =>
		environmentReady(origin, resolve),
	);
	return { ...client, environmentId };
}

/** The first settled answer of a query. */
export function readOnce<A, E>(registry: AtomRegistry.AtomRegistry, query: Atom.Atom<AsyncResult.AsyncResult<A, E>>): Promise<A> {
	return Effect.runPromise(AtomRegistry.getResult(registry, query));
}

/** Asks the server again, whatever an earlier read left behind. */
export function readFresh<A, E>(registry: AtomRegistry.AtomRegistry, query: Atom.Atom<AsyncResult.AsyncResult<A, E>>): Promise<A> {
	registry.refresh(query);
	return Effect.runPromise(AtomRegistry.getResult(registry, query, { suspendOnWaiting: true }));
}

/** The answer that is there, or the first one. */
export function readKnown<A, E>(registry: AtomRegistry.AtomRegistry, query: Atom.Atom<AsyncResult.AsyncResult<A, E>>): Promise<A> {
	return Effect.runPromise(AtomRegistry.getResult(registry, query));
}

/** The folder a thread works in, followed: it can be given a worktree while it is open. */
export function threadFolderAtom(origin: string, environmentId: EnvironmentId, threadId: string): Atom.Atom<string | null> {
	const { shell, threadState } = t3(origin);
	return Atom.make((get) => {
		const projection = AsyncResult.getOrElse(get(threadState.stateAtom(environmentId, ThreadId.make(threadId))), () => null);
		const open = projection === null ? undefined : Option.getOrUndefined(projection.data);
		if (open === undefined) return null;
		const project = Option.getOrUndefined(get(shell.stateValueAtom(environmentId)).snapshot)?.projects.find((each) => each.id === open.thread.projectId);
		return open.thread.worktreePath ?? project?.workspaceRoot ?? null;
	});
}

/** The folder a thread works in now: its own worktree, or its project's. */
export function threadFolder(origin: string, environmentId: EnvironmentId, threadId: string): string | null {
	const { registry, shell } = t3(origin);
	const snapshot = Option.getOrUndefined(registry.get(shell.stateValueAtom(environmentId)).snapshot);
	const thread = snapshot?.threads.find((each) => each.id === threadId);
	return thread?.worktreePath ?? snapshot?.projects.find((each) => each.id === thread?.projectId)?.workspaceRoot ?? null;
}

function selectionOf(choice: ModelChoice) {
	return {
		instanceId: ProviderInstanceId.make(choice.instanceId),
		model: choice.model,
		...(choice.options.length > 0 ? { options: choice.options } : {}),
	};
}

export async function sendToThread(
	origin: string,
	threadId: string,
	text: string,
	access: { readonly from: RuntimeMode | ''; readonly to: RuntimeMode },
	model: ModelChoice | null,
	comments: readonly LineComment[],
	quotes: readonly TerminalQuote[],
): Promise<{ readonly error: string }> {
	const messageId = randomUUID();
	const records = [...comments.map(commentRecord), ...quotes.map(quoteRecord)];
	const context = records.length > 0 ? { version: 1 as const, records } : undefined;
	const written = context ? withComments(withQuotes(text, quotes), comments) : text;
	const mine: SentMessage = { threadId, id: messageId, text: written, comments: sentComments(context), hasContext: context !== undefined, at: Date.now(), instanceId: model?.instanceId ?? '' };
	const failed = (error: string) => {
		if (sending === mine) sending = null;
		reemit();
		return { error };
	};
	sending = mine;
	reemit();
	const { registry, commands, environmentId } = await connectedClient(origin);
	// As T3 does, a mode picked for this thread is saved with the message that uses it.
	if (access.to !== access.from) {
		const saved = await runAtomCommand(registry, commands.setRuntimeMode, {
			environmentId,
			input: { threadId: ThreadId.make(threadId), runtimeMode: access.to },
		});
		if (saved._tag !== 'Success') return failed('The server did not change the permissions.');
	}
	const sent = await runAtomCommand(registry, commands.startTurn, {
		environmentId,
		input: {
			threadId: ThreadId.make(threadId),
			message: {
				messageId: MessageId.make(messageId),
				role: 'user',
				text: written,
				attachments: [],
				...(context ? { context } : {}),
			},
			...(model ? { modelSelection: selectionOf(model) } : {}),
			runtimeMode: access.to,
			interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
		},
	});
	return sent._tag === 'Success' ? { error: '' } : failed('The server did not accept the message.');
}

/** The project for threads that belong to none, made on its first use. */
export async function openScratch(origin: string): Promise<{ readonly projectId: string; readonly error: string }> {
	const { registry, projects, environmentId } = await connectedClient(origin);
	const opened = await runAtomCommand(registry, projects.openScratch, { environmentId, input: {} });
	return opened._tag === 'Success' ? { projectId: opened.value.id, error: '' } : { projectId: '', error: 'Could not start without a project.' };
}

/** Begins a thread and shows it at once; `threadStarted` tells what the server made of it. */
export async function startThread(input: {
	readonly origin: string;
	readonly projectId: string;
	readonly model: ModelChoice;
	readonly text: string;
	readonly access: RuntimeMode;
	readonly place: SendPlace;
}): Promise<{ readonly threadId: string; readonly error: string }> {
	const { registry, commands, shell, beginThread, environmentId } = await connectedClient(input.origin);
	const project = Option.getOrUndefined(registry.get(shell.stateValueAtom(environmentId)).snapshot)?.projects.find((each) => each.id === input.projectId);
	if (project === undefined) return { threadId: '', error: 'The project is no longer there.' };
	const threadId = ThreadId.make(randomUUID());
	const mine: SentMessage = { threadId, id: randomUUID(), text: input.text, comments: [], hasContext: false, at: Date.now(), instanceId: input.model.instanceId };
	const modelSelection = selectionOf(input.model);
	const title = input.text.split('\n')[0]?.slice(0, 80) || 'New thread';
	const { branch, worktree, newWorktree } = input.place;
	const begun = beginThread(environmentId, { id: threadId, projectId: project.id, title, modelSelection, access: input.access, branch, worktree, at: mine.at });
	sending = mine;
	settingUp = newWorktree === null ? '' : threadId;
	const stopLooking = registry.subscribe(shell.stateValueAtom(environmentId), ({ snapshot }) => {
		if (Option.getOrUndefined(snapshot)?.threads.some((thread) => thread.id === threadId)) begun.known();
	});
	started = runAtomCommand(registry, commands.startTurn, {
		environmentId,
		input: {
			threadId,
			message: { messageId: MessageId.make(mine.id), role: 'user', text: input.text, attachments: [] },
			modelSelection,
			titleSeed: title,
			runtimeMode: input.access,
			interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
			bootstrap: {
				createThread: {
					projectId: project.id,
					title,
					modelSelection,
					runtimeMode: input.access,
					interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
					branch,
					worktreePath: worktree,
					createdAt: new Date(mine.at).toISOString(),
				},
				...(newWorktree === null
					? {}
					: {
							prepareWorktree: { projectCwd: project.workspaceRoot, baseBranch: newWorktree.base, ...(newWorktree.fromRemote ? { startFromOrigin: true } : {}) },
							runSetupScript: true,
						}),
			},
		},
	}, { reportFailure: false }).then((sent) => {
		stopLooking();
		if (sent._tag === 'Success') {
			begun.known();
			return '';
		}
		begun.refused();
		if (sending === mine) sending = null;
		return thrownErrorMessage(squashAtomCommandFailure(sent)) ?? 'The server did not start the thread.';
	});
	return { threadId, error: '' };
}

export function threadStarted(): Promise<string> {
	return started;
}
