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
import { createEnvironmentCatalogAtoms, enabledEnvironmentIds } from '@t3tools/client-runtime/state/connections';
import { turnItemDetailRevision, turnItemNeedsDetailFetch } from '@t3tools/client-runtime/work-log/item-detail';
import { createOrchestrationEnvironmentAtoms } from '@t3tools/client-runtime/state/orchestration';
import { runAtomCommand, selectEnvironmentQueryData } from '@t3tools/client-runtime/state/runtime';
import { createEnvironmentShellAtoms, ShellSnapshotLoader } from '@t3tools/client-runtime/state/shell';
import {
	BoundedThreadSnapshotLoader,
	createEnvironmentThreadStateAtoms,
	createThreadEnvironmentAtoms,
	createThreadFamilyAtoms,
	ThreadHistoryController,
} from '@t3tools/client-runtime/state/threads';
import {
	CommandId,
	DEFAULT_PROVIDER_INTERACTION_MODE,
	DEFAULT_RUNTIME_MODE,
	type EnvironmentId,
	MessageId,
	type OrchestrationV2ThreadProjection,
	type OrchestrationV2TurnItem,
	ProjectId,
	ProviderInstanceId,
	ThreadId,
} from '@t3tools/contracts';
import { RelayWebClientId } from '@t3tools/contracts/relay';
import * as Context from 'effect/Context';
import * as Digest from 'effect/crypto/Digest';
import * as SecureRandom from 'effect/crypto/SecureRandom';
import * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as Option from 'effect/Option';
import * as Stream from 'effect/Stream';
import { FetchHttpClient } from 'effect/http';
import { AtomRegistry, Atom } from 'effect/reactivity';
import * as Socket from 'effect/socket/Socket';

export interface ProjectRow {
	readonly id: string;
	readonly title: string;
}

export interface ThreadRow {
	readonly id: string;
	readonly projectId: string;
	readonly title: string;
}

export interface TimelineEntry {
	readonly key: string;
	readonly kind: 'user' | 'assistant' | 'command' | 'file' | 'other';
	readonly text: string;
	readonly streaming: boolean;
	readonly input: string;
	readonly output: string;
	readonly exitCode: string;
	readonly fileName: string;
	readonly additions: string;
	readonly deletions: string;
}

export const DEV_REPLAY_INSTANCE = 'devReplay';
export const DEV_REPLAY_MODELS = ['showcase', 'command-output'] as const;

function timelineFrom(
	projection: OrchestrationV2ThreadProjection,
	details: ReadonlyMap<string, OrchestrationV2TurnItem>,
): TimelineEntry[] {
	const messageText = new Map(projection.messages.map((message) => [message.id, message.text]));
	const entries: TimelineEntry[] = [];
	for (const projected of projection.visibleTurnItems) {
		const item = details.get(projected.item.id) ?? projected.item;
		const base = {
			key: projected.sourceItemId,
			text: '',
			streaming: false,
			input: '',
			output: '',
			exitCode: '',
			fileName: '',
			additions: '',
			deletions: '',
		};
		switch (item.type) {
			case 'user_message':
				entries.push({ ...base, kind: 'user', text: item.textOmitted ? (messageText.get(item.messageId) ?? '') : item.text });
				break;
			case 'assistant_message':
				entries.push({
					...base,
					kind: 'assistant',
					text: item.textOmitted ? (messageText.get(item.messageId) ?? '') : item.text,
					streaming: item.streaming,
				});
				break;
			case 'command_execution':
				entries.push({
					...base,
					kind: 'command',
					input: item.input,
					output: item.output ?? '',
					exitCode: item.exitCode === undefined ? '' : String(item.exitCode),
				});
				break;
			case 'file_change':
				entries.push({
					...base,
					kind: 'file',
					fileName: item.fileName,
					additions: item.additions === undefined ? '' : String(item.additions),
					deletions: item.deletions === undefined ? '' : String(item.deletions),
				});
				break;
			default:
				entries.push({ ...base, kind: 'other', text: item.type });
		}
	}
	return entries;
}

function makeT3Client() {
	const origin = window.location.origin;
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
		CredentialStore.layerMemory(),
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

	const layerConnection = Layer.mergeAll(
		ShellSnapshotLoader.layer,
		BoundedThreadSnapshotLoader.layer,
		ThreadHistoryController.layer,
	).pipe(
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
	const commands = createThreadEnvironmentAtoms(
		runtime,
		families.snapshotAtom,
		shell.statusAtom,
		shell.commandHistoryAtom,
	);
	return { registry, catalog, shell, threadState, commands, orchestration };
}

type T3Client = ReturnType<typeof makeT3Client>;
let client: T3Client | undefined;
function t3(): T3Client {
	client ??= makeT3Client();
	return client;
}

function environmentReady(onEnvironment: (environmentId: EnvironmentId) => void): () => void {
	const { registry, catalog } = t3();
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

// Route params arrive still percent-encoded from the Markless router.
export function routeParam(value: string): string {
	return decodeURIComponent(value);
}

export function threadsOf(threads: readonly ThreadRow[], projectId: string): ThreadRow[] {
	return threads.filter((thread) => thread.projectId === projectId);
}

export function newThreadPath(projectId: string): string {
	return `/new/${encodeURIComponent(projectId)}`;
}

function messageOf(error: unknown): string {
	return error instanceof Error ? error.message : String(error);
}

export async function exchangePairingToken(token: string): Promise<{ readonly authenticated: boolean; readonly error: string }> {
	const exchange = Effect.gen(function* () {
		const api = yield* makeEnvironmentHttpApiClient(`${window.location.origin}/`);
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

export interface ShellView {
	readonly status: 'connecting' | 'live' | 'failed';
	readonly error: string;
	readonly projects: ProjectRow[];
	readonly threads: ThreadRow[];
}

export function watchShell(onShell: (view: ShellView) => void): void {
	const { registry, shell } = t3();
	environmentReady((environmentId) => {
		registry.subscribe(
			shell.stateValueAtom(environmentId),
			(value) => {
				const error = Option.getOrElse(value.error, () => '');
				const snapshot = Option.getOrUndefined(value.snapshot);
				onShell({
					status: error !== '' ? 'failed' : value.status === 'live' ? 'live' : 'connecting',
					error,
					projects: (snapshot?.projects ?? []).map((project) => ({ id: project.id, title: project.title })),
					threads: (snapshot?.threads ?? []).map((thread) => ({
						id: thread.id,
						projectId: thread.projectId,
						title: thread.title,
					})),
				});
			},
			{ immediate: true },
		);
	});
}

export interface ThreadView {
	readonly title: string;
	readonly timeline: TimelineEntry[];
}

// The thread snapshot leaves settled tool bodies out; T3's own item-detail rules say which to fetch with getTurnItem.
export function watchThread(threadId: string, onThread: (view: ThreadView) => void): void {
	const { registry, threadState, orchestration } = t3();
	const details = new Map<string, OrchestrationV2TurnItem>();
	const requested = new Set<string>();
	let latest: OrchestrationV2ThreadProjection | undefined;
	const emit = () => {
		if (latest !== undefined) onThread({ title: latest.thread.title, timeline: timelineFrom(latest, details) });
	};
	environmentReady((environmentId) => {
		registry.subscribe(
			threadState.stateAtom(environmentId, ThreadId.make(threadId)),
			(result) => {
				if (result._tag !== 'Success') return;
				const projection = Option.getOrUndefined(result.value.data);
				if (projection === undefined) return;
				latest = projection;
				for (const { item } of projection.visibleTurnItems) {
					if (!turnItemNeedsDetailFetch(item) || requested.has(item.id)) continue;
					requested.add(item.id);
					registry.subscribe(
						orchestration.turnItem({ environmentId, input: { threadId: ThreadId.make(threadId), itemId: item.id, revision: turnItemDetailRevision(item) } }),
						(answer) => {
							const full = selectEnvironmentQueryData(answer)?.item;
							if (full == null) return;
							details.set(item.id, full);
							emit();
						},
						{ immediate: true },
					);
				}
				emit();
			},
			{ immediate: true },
		);
	});
}

export async function startDevReplayThread(input: {
	readonly projectId: string;
	readonly model: string;
	readonly text: string;
}): Promise<{ readonly threadId: string; readonly error: string }> {
	const { registry, commands } = t3();
	const environmentId = await new Promise<EnvironmentId>((resolve) => environmentReady(resolve));
	const threadId = ThreadId.make(crypto.randomUUID());
	const modelSelection = { instanceId: ProviderInstanceId.make(DEV_REPLAY_INSTANCE), model: input.model };
	const created = await runAtomCommand(registry, commands.create, {
		environmentId,
		input: {
			commandId: CommandId.make(crypto.randomUUID()),
			threadId,
			projectId: ProjectId.make(input.projectId),
			title: input.text.split('\n')[0]?.slice(0, 80) || 'New thread',
			modelSelection,
			runtimeMode: DEFAULT_RUNTIME_MODE,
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
			message: { messageId: MessageId.make(crypto.randomUUID()), role: 'user', text: input.text, attachments: [] },
			modelSelection,
			runtimeMode: DEFAULT_RUNTIME_MODE,
			interactionMode: DEFAULT_PROVIDER_INTERACTION_MODE,
		},
	});
	if (sent._tag !== 'Success') return { threadId, error: 'The server did not accept the message.' };
	return { threadId, error: '' };
}
