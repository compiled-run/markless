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
import { fetchRemoteEnvironmentDescriptor } from '@t3tools/client-runtime/environment';
import { layerRemoteHttpClient, makeEnvironmentHttpApiClient } from '@t3tools/client-runtime/rpc';
import * as ClientState from '@t3tools/client-runtime/state/client-state';
import { createEnvironmentCatalogAtoms, enabledEnvironmentIds } from '@t3tools/client-runtime/state/connections';
import { turnItemDetailRevision, turnItemNeedsDetailFetch } from '@t3tools/client-runtime/work-log/item-detail';
import {
	buildThreadFeed,
	createThreadFeedCache,
	deriveThreadFeedPresentation,
	type ThreadFeedCache,
} from '@t3tools/client-runtime/work-log/thread-feed';
import { createOrchestrationEnvironmentAtoms } from '@t3tools/client-runtime/state/orchestration';
import { createEnvironmentSessionAtoms } from '@t3tools/client-runtime/state/session';
import { runAtomCommand, selectEnvironmentQueryData } from '@t3tools/client-runtime/state/runtime';
import { createServerEnvironmentAtoms } from '@t3tools/client-runtime/state/server';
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
	ThreadHistoryController,
} from '@t3tools/client-runtime/state/threads';
import {
	AuthSettingsWriteScope,
	CommandId,
	DEFAULT_PROVIDER_INTERACTION_MODE,
	type EnvironmentId,
	MessageId,
	type OrchestrationV2ThreadProjection,
	type OrchestrationV2TurnItem,
	ProjectId,
	ProviderInstanceId,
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
import { AtomRegistry, Atom } from 'effect/reactivity';
import * as Socket from 'effect/socket/Socket';
import { initializeGT } from 'gt-i18n';
import { type MarkdownBlock, markdownBlocks } from './markdown.ts';
import type { ModelChoice } from './models.ts';
import { pendingWork, type PendingWork } from './requests.ts';

// T3's client writes its errors through this library and throws, unseen, before it is set up.
void initializeGT({ defaultLocale: 'en', locales: ['en'] });

/** A v4 UUID, as T3 Code's web app makes one: `crypto.randomUUID` exists only in a secure context, so not over plain HTTP on the LAN. */
function randomUUID(): string {
	const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6]! & 0x0f) | 0x40;
	bytes[8] = (bytes[8]! & 0x3f) | 0x80;
	const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface ProjectRow {
	readonly id: string;
	readonly title: string;
}

export interface ThreadRow {
	readonly id: string;
	readonly projectId: string;
	readonly projectTitle: string;
	readonly projectBadge: string;
	readonly environment: string;
	readonly title: string;
	readonly ago: string;
}

export interface TimelineEntry {
	readonly key: string;
	readonly kind: 'user' | 'assistant' | 'fold' | 'command' | 'file' | 'other';
	readonly text: string;
	readonly streaming: boolean;
	readonly runId: string;
	readonly expanded: boolean;
	readonly input: string;
	readonly output: string;
	readonly exitCode: string;
	readonly fileName: string;
	readonly additions: string;
	readonly deletions: string;
	/** An assistant message's markdown as T3 Code renders it; empty for every other entry. */
	readonly markdown: readonly MarkdownBlock[];
}

// T3's own feed rules (work-log/thread-feed, as its phone app uses them) fold a settled run's work under "Worked for".
function timelineFrom(
	projection: OrchestrationV2ThreadProjection,
	details: ReadonlyMap<string, OrchestrationV2TurnItem>,
	expandedRuns: ReadonlySet<RunId>,
	cache: ThreadFeedCache,
): TimelineEntry[] {
	const feed = buildThreadFeed(projection.visibleTurnItems, {
		attempts: projection.attempts,
		nodes: projection.nodes,
		cache,
	});
	const run = projection.runs.at(-1);
	const iso = (value: DateTime.Utc | null) => (value === null ? null : DateTime.formatIso(value));
	const latestRun =
		run === undefined
			? null
			: { runId: run.id, status: run.status, startedAt: iso(run.startedAt), completedAt: iso(run.completedAt) };
	const rows = deriveThreadFeedPresentation(feed, latestRun, expandedRuns, new Set(), null, false, cache);
	const entries: TimelineEntry[] = [];
	const base = {
		text: '',
		streaming: false,
		runId: '',
		expanded: false,
		input: '',
		output: '',
		exitCode: '',
		fileName: '',
		additions: '',
		deletions: '',
		markdown: [],
	};
	for (const row of rows) {
		switch (row.type) {
			case 'message':
				entries.push({
					...base,
					key: row.id,
					kind: row.message.role === 'user' ? 'user' : 'assistant',
					text: row.message.text,
					streaming: row.message.streaming,
					markdown: row.message.role === 'user' ? [] : markdownBlocks(row.message.text),
				});
				break;
			case 'run-fold':
				entries.push({ ...base, key: row.id, kind: 'fold', text: row.label, runId: row.runId, expanded: row.expanded, streaming: row.workingSince !== undefined });
				break;
			case 'thinking':
				entries.push({ ...base, key: row.id, kind: 'other', text: row.label ?? 'Thinking', streaming: true });
				break;
			case 'activity-group':
				for (const activity of row.activities) {
					const item = details.get(activity.projectedItem.item.id) ?? activity.projectedItem.item;
					const key = `${row.id}:${activity.id}`;
					if (item.type === 'command_execution') {
						entries.push({
							...base,
							key,
							kind: 'command',
							text: activity.summary,
							input: item.input,
							output: item.output ?? '',
							exitCode: item.exitCode === undefined ? '' : String(item.exitCode),
						});
					} else if (item.type === 'file_change') {
						entries.push({
							...base,
							key,
							kind: 'file',
							text: activity.summary,
							fileName: item.fileName,
							additions: item.additions === undefined ? '' : String(item.additions),
							deletions: item.deletions === undefined ? '' : String(item.deletions),
						});
					} else {
						entries.push({ ...base, key, kind: 'other', text: activity.summary });
					}
				}
				break;
			default:
				break;
		}
	}
	return entries;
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
	const threadState = createEnvironmentThreadStateAtoms(runtime);
	const families = createThreadFamilyAtoms(runtime, shell.stateAtom);
	const orchestration = createOrchestrationEnvironmentAtoms(runtime, { shellState: shell.stateValueAtom });
	const commands = createThreadEnvironmentAtoms(runtime, families.snapshotAtom, shell.commandHistoryAtom);
	const session = createEnvironmentSessionAtoms(runtime);
	const server = createServerEnvironmentAtoms(runtime, {
		initialConfigValueAtom: session.initialConfigValueAtom,
		omitRefreshedProviders: true,
	});
	return { registry, catalog, shell, threadState, commands, orchestration, session, server };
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
	return (projects.find((project) => project.id === projectId) ?? projects[0])?.title ?? '';
}

export function matchingThreads(threads: readonly ThreadRow[], query: string): ThreadRow[] {
	const needle = query.trim().toLowerCase();
	return needle === '' ? [...threads] : threads.filter((thread) => thread.title.toLowerCase().includes(needle));
}

export interface ProjectGroup {
	readonly project: ProjectRow;
	readonly threads: readonly ThreadRow[];
}

/** Each project with its threads that match `query`, newest first, as T3 groups them under project headers. */
export function threadsByProject(projects: readonly ProjectRow[], threads: readonly ThreadRow[], query: string): ProjectGroup[] {
	const shown = matchingThreads(threads, query);
	return projects
		.map((project) => ({ project, threads: shown.filter((thread) => thread.projectId === project.id) }))
		.filter((group) => group.threads.length > 0);
}

export function newThreadPath(projectId: string): string {
	return `/new/${encodeURIComponent(projectId)}`;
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
		return { authenticated: false, error: messageOf(error) };
	}
}

// The two-letter badge T3 shows for a project without a favicon.
export function projectBadge(title: string): string {
	const words = title.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
	const letters = words.length > 1 ? `${words[0]![0]}${words[1]![0]}` : (words[0] ?? '').slice(0, 2);
	return letters.toUpperCase();
}

function ago(epochMillis: number): string {
	const seconds = Math.max(0, (Date.now() - epochMillis) / 1000);
	if (seconds < 60) return 'now';
	if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
	if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h`;
	return `${Math.floor(seconds / 86_400)}d`;
}

export interface ShellView {
	readonly status: 'connecting' | 'live' | 'failed';
	readonly error: string;
	readonly projects: ProjectRow[];
	readonly threads: ThreadRow[];
}

export function watchShell(origin: string, onShell: (view: ShellView) => void): void {
	const { registry, shell, catalog } = t3(origin);
	environmentReady(origin, (environmentId) => {
		registry.subscribe(
			catalog.stateAtom(environmentId),
			(result) => {
				if (result._tag === 'Failure') onShell({ status: 'failed', error: 'The connection to the server could not start.', projects: [], threads: [] });
			},
			{ immediate: true },
		);
		registry.subscribe(
			shell.stateValueAtom(environmentId),
			(value) => {
				const error = Option.match(value.error, { onNone: () => '', onSome: (failure) => EnvironmentShells.shellErrorText(failure) });
				const snapshot = Option.getOrUndefined(value.snapshot);
				onShell({
					status: error !== '' ? 'failed' : value.status === 'live' ? 'live' : 'connecting',
					error,
					projects: (snapshot?.projects ?? []).map((project) => ({ id: project.id, title: project.title })),
					threads: [...(snapshot?.threads ?? [])]
						.sort((a, b) => DateTime.toEpochMillis(b.updatedAt) - DateTime.toEpochMillis(a.updatedAt))
						.map((thread) => {
							const projectTitle = snapshot?.projects.find((project) => project.id === thread.projectId)?.title ?? '';
							return {
								id: thread.id,
								projectId: thread.projectId,
								projectTitle,
								projectBadge: projectBadge(projectTitle),
								environment: registry.get(catalog.catalogValueAtom).entries.get(environmentId)?.target.label ?? '',
								title: thread.title,
								ago: ago(DateTime.toEpochMillis(thread.updatedAt)),
							};
						}),
				});
			},
			{ immediate: true },
		);
	});
}

export interface ThreadView extends PendingWork {
	readonly title: string;
	readonly projectId: string;
	readonly access: RuntimeMode;
	readonly model: ModelChoice;
	readonly timeline: TimelineEntry[];
}

const expandedRuns = new Set<RunId>();
let reemit: () => void = () => {};
let closeOpenThread: () => void = () => {};

/** Opens or closes a settled run's "Worked for" fold in the open thread. */
export function toggleRun(runId: string): void {
	const id = runId as RunId;
	if (expandedRuns.has(id)) expandedRuns.delete(id);
	else expandedRuns.add(id);
	reemit();
}

// Run after each thread view reached its watcher, so a reader of the page sees the view's rows: the timeline follows its end
// from here, as T3 follows from the list changing.
const threadShown = new Set<() => void>();
export function afterThreadShown(listener: () => void): () => void {
	threadShown.add(listener);
	return () => threadShown.delete(listener);
}

// One thread is open at a time: watching another ends the first.
// The thread snapshot leaves settled tool bodies out; T3's own item-detail rules say which to fetch with getTurnItem.
export function watchThread(origin: string, threadId: string, onThread: (view: ThreadView) => void): void {
	closeOpenThread();
	const { registry, threadState, orchestration, session } = t3(origin);
	const stops: (() => void)[] = [];
	let mayRemember = false;
	const details = new Map<string, OrchestrationV2TurnItem>();
	const requested = new Set<string>();
	const cache = createThreadFeedCache();
	let latest: OrchestrationV2ThreadProjection | undefined;
	const emit = () => {
		if (latest === undefined) return;
		onThread({
			title: latest.thread.title,
			projectId: latest.thread.projectId,
			access: latest.thread.runtimeMode,
			model: {
				instanceId: latest.thread.modelSelection.instanceId,
				model: latest.thread.modelSelection.model,
				options: latest.thread.modelSelection.options ?? [],
			},
			timeline: timelineFrom(latest, details, expandedRuns, cache),
			...pendingWork(latest, mayRemember),
		});
		for (const listener of threadShown) listener();
	};
	expandedRuns.clear();
	reemit = emit;
	const watch = (environmentId: EnvironmentId) => {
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
				const projection = Option.getOrUndefined(result.value.data);
				if (projection === undefined) return;
				latest = projection;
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

/** The client's registry and commands once its environment is known. */
export async function connectedClient(origin: string) {
	const { registry, commands, server } = t3(origin);
	const environmentId = await new Promise<EnvironmentId>((resolve) =>
		environmentReady(origin, resolve),
	);
	return { registry, commands, server, environmentId };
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
): Promise<{ readonly error: string }> {
	const { registry, commands, environmentId } = await connectedClient(origin);
	// As T3 does, a mode picked for this thread is saved with the message that uses it.
	if (access.to !== access.from) {
		const saved = await runAtomCommand(registry, commands.setRuntimeMode, {
			environmentId,
			input: { threadId: ThreadId.make(threadId), runtimeMode: access.to },
		});
		if (saved._tag !== 'Success') return { error: 'The server did not change the permissions.' };
	}
	const sent = await runAtomCommand(registry, commands.startTurn, {
		environmentId,
		input: {
			threadId: ThreadId.make(threadId),
			message: {
				messageId: MessageId.make(randomUUID()),
				role: 'user',
				text,
				attachments: [],
			},
			...(model ? { modelSelection: selectionOf(model) } : {}),
			runtimeMode: access.to,
			interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
		},
	});
	return { error: sent._tag === 'Success' ? '' : 'The server did not accept the message.' };
}

export async function startThread(input: {
	readonly origin: string;
	readonly projectId: string;
	readonly model: ModelChoice;
	readonly text: string;
	readonly access: RuntimeMode;
}): Promise<{ readonly threadId: string; readonly error: string }> {
	const origin = input.origin;
	const { registry, commands, environmentId } = await connectedClient(origin);
	const threadId = ThreadId.make(randomUUID());
	const modelSelection = selectionOf(input.model);
	const created = await runAtomCommand(registry, commands.create, {
		environmentId,
		input: {
			commandId: CommandId.make(randomUUID()),
			threadId,
			projectId: ProjectId.make(input.projectId),
			title: input.text.split('\n')[0]?.slice(0, 80) || 'New thread',
			modelSelection,
			runtimeMode: input.access,
			interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
			branch: null,
			worktreePath: null,
		},
	});
	if (created._tag !== 'Success') return { threadId: '', error: 'The server did not create the thread.' };
	const sent = await runAtomCommand(registry, commands.startTurn, {
		environmentId,
		input: {
			threadId,
			message: { messageId: MessageId.make(randomUUID()), role: 'user', text: input.text, attachments: [] },
			modelSelection,
			runtimeMode: input.access,
			interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
		},
	});
	if (sent._tag !== 'Success') return { threadId, error: 'The server did not accept the message.' };
	return { threadId, error: '' };
}
