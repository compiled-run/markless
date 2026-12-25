// Bridges T3 Code's client-runtime (lib/t3-client.ts) into Markless shared state.
import type { EnvironmentMachineKind, ProviderApprovalDecision, RuntimeMode } from '@t3tools/contracts';
import { computed, shared, state } from '@markless/core';
import { accessMode } from './access-modes.ts';
import { refreshModels, saveFavorite, watchCatalog } from './catalog.ts';
import { cancelLater, later } from './later.ts';
import { type ApprovalView, draftOf, type QuestionDrafts, questionStep, type QuestionView, setAside, withOption, withTyped } from './requests.ts';
import type { LineComment } from './line-comments.ts';
import type { TerminalQuote } from './terminal-quotes.ts';
import { type ModelChoice, NO_MODELS } from './models.ts';
import {
	exchangePairingToken,
	openScratch,
	type ProjectRow,
	sendToThread,
	startThread,
	toggleRun,
	type ThreadRow,
	toggleRow,
	watchShell,
	watchThread,
} from './t3-client.ts';
import { LOADING, type ThreadSync } from './thread-sync.ts';
import type { TimelineEntry } from './timeline.ts';
import { answerApproval, answerQuestions, dismissQuestion, stopTurn } from './thread-commands.ts';

export type PairingPhase = 'unpaired' | 'pairing' | 'paired' | 'rejected';
export type ConnectionPhase = 'idle' | 'connecting' | 'live' | 'failed';
export type SendPhase = 'idle' | 'sending' | 'sent' | 'failed';
// T3's timeline follow: the timeline keeps its end in view while following; the reader scrolling away releases it.
export type TimelineFollow = 'following' | 'released';

// Stop waits for the server to end the run; after STOP_PATIENCE it can be pressed again.
export type StopPhase = 'idle' | 'stopping' | 'overdue';
const STOP_PATIENCE = 10_000;

function moved<T>(kept: Readonly<Record<string, T>>, from: string, to: string): Readonly<Record<string, T>> {
	const { [`new:${from}`]: value, ...rest } = kept;
	return value === undefined ? kept : { ...rest, [`new:${to}`]: value };
}

export const agentChat = shared(
	() => {
		const box = state({
			pairing: 'unpaired' as PairingPhase,
			pairingError: '',
			connection: 'idle' as ConnectionPhase,
			connectionError: '',
			projects: [] as ProjectRow[],
			threads: [] as ThreadRow[],
			// The computer the server runs on.
			environment: '',
			machine: 'server' as EnvironmentMachineKind,
			offersScratch: false,
			threadId: '',
			threadTitle: '',
			threadProjectId: '',
			threadWorktree: '',
			threadAccess: '' as RuntimeMode | '',
			// The open thread's model; null until the thread has arrived.
			threadModel: null as ModelChoice | null,
			catalog: NO_MODELS,
			timeline: [] as TimelineEntry[],
			sync: LOADING as ThreadSync,
			follow: 'following' as TimelineFollow,
			send: 'idle' as SendPhase,
			sendError: '',
			sentThreadId: '',
			approvals: [] as readonly ApprovalView[],
			// The approval whose answer is on its way.
			deciding: '',
			questions: [] as readonly QuestionView[],
			questionIndex: 0,
			answers: {} as QuestionDrafts,
			response: 'idle' as 'idle' | 'sending',
			stoppable: false,
			stop: 'idle' as StopPhase,
			// What went wrong with the open thread, in words for the reader.
			threadError: '',
			// Unsent messages by thread id, or by `new:` and the project id.
			drafts: {} as Readonly<Record<string, string>>,
			// Access modes picked and not sent yet, under the same keys.
			pickedAccess: {} as Readonly<Record<string, RuntimeMode>>,
			pickedModels: {} as Readonly<Record<string, ModelChoice>>,
			// The T3 server's origin the shell connected to; later calls reach the same server.
			server: '',
		});

		const question = computed(() => questionStep(box.questions[0], box.answers, box.questionIndex));

		return {
			...box,
			question,

			async pair(origin: string, token: string) {
				box.pairing = 'pairing';
				box.pairingError = '';
				const result = await exchangePairingToken(origin, token);
				box.pairing = result.authenticated ? 'paired' : 'rejected';
				box.pairingError = result.error;
			},

			connectShell(origin: string) {
				if (box.connection !== 'idle') return;
				box.server = origin;
				box.connection = 'connecting';
				void watchCatalog(origin, (catalog) => {
					box.catalog = catalog;
				});
				watchShell(origin, (view) => {
					box.connection = view.status;
					box.connectionError = view.error;
					box.projects = view.projects;
					box.threads = view.threads;
					box.environment = view.environment;
					box.machine = view.machine;
					box.offersScratch = view.offersScratch;
				});
			},

			openThread(threadId: string) {
				if (box.threadId === threadId) return;
				cancelLater('next-question');
				cancelLater('stop-overdue');
				box.threadId = threadId;
				const listed = box.threads.find((thread) => thread.id === threadId);
				box.threadTitle = listed?.title ?? '';
				box.threadProjectId = listed?.projectId ?? '';
				box.threadWorktree = '';
				box.threadAccess = '';
				box.threadModel = null;
				box.sync = LOADING;
				box.timeline = [];
				box.follow = 'following';
				box.approvals = [];
				box.deciding = '';
				box.questions = [];
				box.questionIndex = 0;
				box.answers = {};
				box.response = 'idle';
				box.stoppable = false;
				box.stop = 'idle';
				box.threadError = '';
				watchThread(box.server, threadId, (view) => {
					box.threadTitle = view.title;
					box.threadProjectId = view.projectId;
					box.threadWorktree = view.worktree;
					box.threadAccess = view.access;
					box.threadModel = view.model;
					box.timeline = view.timeline;
					box.approvals = view.approvals;
					if (view.questions[0]?.id !== box.questions[0]?.id) {
						cancelLater('next-question');
						box.questionIndex = 0;
						box.answers = {};
					}
					box.questions = view.questions;
					box.stoppable = view.stoppable;
					if (!view.stoppable) box.stop = 'idle';
				}, (sync) => {
					box.sync = sync;
				});
			},

			async decide(requestId: string, decision: ProviderApprovalDecision) {
				if (box.deciding === requestId) return;
				box.deciding = requestId;
				box.threadError = await answerApproval(box.server, box.threadId, requestId, decision);
				box.deciding = '';
			},

			pickOption(value: string) {
				const request = box.questions[0];
				if (!request || !question || box.response === 'sending') return;
				box.drafts = { ...box.drafts, [box.threadId]: setAside(draftOf(box.drafts, box.threadId), question.typed) };
				box.answers = withOption(request, box.answers, question.questionId, value);
			},

			async nextQuestion() {
				const request = box.questions[0];
				if (!request?.answerable || !question?.canAdvance || box.response === 'sending') return;
				if (box.questionIndex < request.questions.length - 1) {
					box.questionIndex += 1;
					return;
				}
				box.response = 'sending';
				box.threadError = await answerQuestions(box.server, box.threadId, request, box.answers);
				box.response = 'idle';
			},

			typeAnswer(text: string) {
				const request = box.questions[0];
				if (request && question) box.answers = withTyped(request, box.answers, question.questionId, text);
			},

			previousQuestion() {
				if (box.questionIndex > 0) box.questionIndex -= 1;
			},

			async dismissQuestion() {
				const request = box.questions[0];
				if (!request || box.response === 'sending') return;
				box.response = 'sending';
				box.threadError = await dismissQuestion(box.server, box.threadId, request.id);
				box.response = 'idle';
			},

			async stopRun() {
				if (!box.stoppable || box.stop === 'stopping') return;
				box.stop = 'stopping';
				later('stop-overdue', STOP_PATIENCE, () => {
					if (box.stop === 'stopping') box.stop = 'overdue';
				});
				const error = await stopTurn(box.server, box.threadId);
				if (error === '') return;
				box.threadError = error;
				box.stop = 'idle';
			},

			writeDraft(key: string, text: string) {
				box.drafts = { ...box.drafts, [key]: text };
			},

			/** What was written and picked for a new thread goes along to the project picked instead. */
			moveDraft(from: string, to: string) {
				if (from === to) return;
				box.drafts = moved(box.drafts, from, to);
				box.pickedAccess = moved(box.pickedAccess, from, to);
				box.pickedModels = moved(box.pickedModels, from, to);
			},

			async startWithoutProject() {
				const { projectId, error } = await openScratch(box.server);
				box.sendError = error;
				return projectId;
			},

			pickAccess(key: string, mode: string) {
				box.pickedAccess = { ...box.pickedAccess, [key]: accessMode(mode).mode };
			},

			pickModel(key: string, choice: ModelChoice) {
				box.pickedModels = { ...box.pickedModels, [key]: choice };
			},

			modelsOpened() {
				void refreshModels(box.server);
			},

			async star(key: string) {
				const row = box.catalog.models.find((model) => model.key === key);
				if (!row) return;
				const mark = (isFavorite: boolean) => {
					box.catalog = { ...box.catalog, models: box.catalog.models.map((model) => (model.key === key ? { ...model, isFavorite } : model)) };
				};
				mark(!row.isFavorite);
				box.sendError = await saveFavorite(box.server, { instanceId: row.instanceId, model: row.slug }, !row.isFavorite);
				if (box.sendError) mark(row.isFavorite);
			},

			readerScrolled(went: 'end' | 'away' | 'nowhere') {
				if (went === 'end') box.follow = 'following';
				if (went === 'away') box.follow = 'released';
			},

			toggleFold(runId: string) {
				toggleRun(runId);
			},

			toggleRow(rowId: string) {
				toggleRow(rowId);
			},

			async sendFollowUp(message: { readonly threadId: string; readonly text: string; readonly access: RuntimeMode; readonly model: ModelChoice | null; readonly comments: readonly LineComment[]; readonly quotes: readonly TerminalQuote[] }) {
				// As T3 does: your own message is followed, wherever you had scrolled.
				box.follow = 'following';
				box.send = 'sending';
				box.sendError = '';
				const result = await sendToThread(box.server, message.threadId, message.text, { from: box.threadAccess, to: message.access }, message.model, message.comments, message.quotes);
				box.sendError = result.error;
				box.send = result.error === '' ? 'sent' : 'failed';
			},

			async startThread(projectId: string, model: ModelChoice, text: string, access: RuntimeMode) {
				box.send = 'sending';
				box.sendError = '';
				const result = await startThread({ origin: box.server, projectId, model, text, access });
				box.sentThreadId = result.threadId;
				box.sendError = result.error;
				box.send = result.error === '' ? 'sent' : 'failed';
			},
		};
	},
	{ scope: 'app' },
);
