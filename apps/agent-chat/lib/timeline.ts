// The rows of an open thread, from T3 Code's own feed rules (work-log/thread-feed): what the agent does now, and a settled run's work under "Worked for".
import { deriveRunlessWorkStartedAt, deriveThreadActivityRun, deriveThreadRuntime, pendingProviderStartup, presentProviderStarting, type ProviderDrivers } from '@t3tools/client-runtime/state/thread-execution';
import { workspacePreparationRetryRunIds } from '@t3tools/client-runtime/state/turn-item-presentation';
import { resolveThreadWorkingStartedAt } from '@t3tools/client-runtime/state/models';
import { toolGroupSummaryIconName, workEntryIconName, type WorkEntryIconName } from '@t3tools/client-runtime/work-log/entry-icon';
import {
	buildThreadFeed,
	deriveThreadFeedPresentation,
	LIVE_ACTIVITY_ROW_ID,
	type ThreadFeedActivity,
	type ThreadFeedCache,
	type ThreadFeedEntry,
	workEntryRowLabel,
} from '@t3tools/client-runtime/work-log/thread-feed';
import { getQuestionAnswerHistory } from '@t3tools/client-runtime/work-log/user-input';
import { ORCHESTRATION_V2_WORKSPACE_PREPARATION_FAILURE_CODE, type OrchestrationMessageContext, type OrchestrationV2ThreadProjection, type OrchestrationV2TurnItem, ProviderInstanceId, type RunId, type WorktreeSetupSnapshot } from '@t3tools/contracts';
import { replaceComposerContextReferences } from '@t3tools/shared/composerContextReferences';
import * as DateTime from 'effect/DateTime';
import type { CodeReader } from './code-blocks.ts';
import type { MarkdownBlock, markdownReader } from './markdown.ts';
import { messageTime } from './message-time.ts';
import { worktreeSetupAgentStarted } from '@t3tools/client-runtime/worktree-setup';
import { setupPlace } from './worktree-setup.ts';

export interface SentComment {
	readonly key: string;
	readonly path: string;
	readonly place: string;
	readonly text: string;
	readonly lines: readonly { readonly key: string; readonly kind: 'added' | 'removed' | 'same'; readonly text: string }[];
}

export interface TimelineEntry {
	readonly key: string;
	/** A `step` opens on a press; a `line` has nothing behind it. */
	readonly kind: 'user' | 'assistant' | 'footer' | 'fold' | 'working' | 'step' | 'line' | 'thoughts' | 'setup' | 'problem';
	readonly text: string;
	readonly streaming: boolean;
	/** An answer that grew while it was on screen: its new blocks fade in. */
	readonly arriving: boolean;
	readonly runId: string;
	readonly expanded: boolean;
	/** When the agent began, on this computer's clock; of a `working` row. */
	readonly since: number;
	readonly icon: WorkEntryIconName | 'circle-stop';
	readonly isFailed: boolean;
	/** Something the reader should know that stopped nothing. */
	readonly isNotice: boolean;
	/** What the server said about a `problem`; '' when its text says it all. */
	readonly reason: string;
	/** The run whose folder could not be prepared and can be tried again; '' for none. */
	readonly retry: string;
	/** Of a `working` row: its worktree is still being made, or goes on being set up behind the agent. */
	readonly setup: 'none' | 'making' | 'behind';
	/** One step of the group above it. */
	readonly isStep: boolean;
	/** What the agent thinks while it does this. */
	readonly thought: string;
	/** What a press on a `step` opens. */
	readonly opens: string;
	/** Said after the text, paler: why a run stopped. */
	readonly aside: string;
	/** What the user chose, behind the question it answers. */
	readonly answer: string;
	readonly detail: StepDetail | null;
	/** The comments on lines of a diff that a message carried. */
	readonly comments: readonly SentComment[];
	/** When a message was written, once it can be copied; '' while the agent still works on it. */
	readonly time: string;
	/** A message's markdown as T3 Code renders it; empty for every other entry. */
	readonly markdown: readonly MarkdownBlock[];
}

export interface StepDetail {
	readonly kind: 'command' | 'file' | 'text' | 'answers';
	readonly input: string;
	readonly output: string;
	readonly exitCode: string;
	readonly additions: string;
	readonly deletions: string;
	readonly answers: readonly { readonly key: string; readonly question: string; readonly text: string }[];
}

/** A message the server has not shown back yet. */
export interface SentMessage {
	readonly threadId: string;
	readonly id: string;
	readonly text: string;
	readonly comments: readonly SentComment[];
	/** It carries comments or terminal lines, which its text refers to. */
	readonly hasContext: boolean;
	readonly at: number;
	/** The agent picked for it; empty for the thread's own. */
	readonly instanceId: string;
}

export interface Arrivals {
	readonly read: (key: string, text: string, isStreaming: boolean) => boolean;
	/** The conversation is on screen: an answer that comes from now on is seen arriving. */
	readonly shown: () => void;
}

export function arrivals(): Arrivals {
	const texts = new Map<string, string>();
	const arriving = new Set<string>();
	let isShown = false;
	return {
		read(key, text, isStreaming) {
			const known = texts.get(key);
			if (isStreaming && (known === undefined ? isShown : known !== text)) arriving.add(key);
			texts.set(key, text);
			return arriving.has(key);
		},
		shown() {
			isShown = true;
		},
	};
}

interface TimelineInput {
	readonly projection: OrchestrationV2ThreadProjection;
	/** Full items by id, for those the snapshot leaves short. */
	readonly details: ReadonlyMap<string, OrchestrationV2TurnItem>;
	readonly openRuns: ReadonlySet<RunId>;
	readonly openRows: ReadonlySet<string>;
	readonly sending: SentMessage | null;
	/** The making of the thread's own worktree, while it is worth showing. */
	readonly setup: WorktreeSetupSnapshot | null;
	/** A worktree was asked for with the message, and the server has not told of it yet. */
	readonly isMakingWorktree: boolean;
	readonly providers: ProviderDrivers;
	/** The folder the agent works in: labels name files from it. */
	readonly folder: string | null;
	/** How far the server's clock is ahead of this computer's, in milliseconds. */
	readonly clockAhead: number;
	readonly cache: ThreadFeedCache;
	readonly readMarkdown: ReturnType<typeof markdownReader>;
	/** The same for what the user typed, whose line breaks stay. */
	readonly readTyped: ReturnType<typeof markdownReader>;
	readonly code: Pick<CodeReader, 'read'>;
	readonly arrivals: Arrivals;
}

const EMPTY: Omit<TimelineEntry, 'key' | 'kind'> = {
	text: '',
	streaming: false,
	arriving: false,
	runId: '',
	expanded: false,
	since: 0,
	icon: 'zap',
	isFailed: false,
	isNotice: false,
	reason: '',
	retry: '',
	setup: 'none',
	isStep: false,
	thought: '',
	opens: '',
	aside: '',
	answer: '',
	detail: null,
	comments: [],
	time: '',
	markdown: [],
};

export function sentComments(context: OrchestrationMessageContext | undefined): SentComment[] {
	return (context?.records ?? []).flatMap((record) => {
		if ('payload' in record || record.kind !== 'review-comment') return [];
		const lines = record.diff.split('\n').filter((line) => !line.startsWith('@@'));
		return {
			key: record.contextId,
			path: record.filePath,
			place: `${record.sectionTitle} · ${record.rangeLabel}`,
			text: record.text,
			lines: lines.map((text, index) => ({ key: String(index), kind: text.startsWith('+') ? 'added' : text.startsWith('-') ? 'removed' : 'same', text }) as const),
		};
	});
}

/** A message as typed: the comments it carried are shown as cards, not as links in it. */
function withoutReferences(text: string, comments: readonly SentComment[], hasContext: boolean): string {
	if (!hasContext) return text;
	const cards = new Set(comments.map((comment) => comment.key));
	return replaceComposerContextReferences(text, (reference) => (cards.has(reference.contextId) ? '' : reference.label)).trim();
}

function userEntry(input: TimelineInput, id: string, typed: string, comments: readonly SentComment[], hasContext: boolean, at: string): TimelineEntry {
	const text = withoutReferences(typed, comments, hasContext);
	return { ...EMPTY, key: id, kind: 'user', text, comments, time: messageTime(at), markdown: input.code.read(id, input.readTyped(id, text)) };
}

function answersOf(item: OrchestrationV2TurnItem) {
	return item.type === 'user_input_request' && item.questionAnswer ? getQuestionAnswerHistory(item.questionAnswer, item.questions) : null;
}

function detailOf(item: OrchestrationV2TurnItem, activity: ThreadFeedActivity): StepDetail | null {
	const empty = { input: '', output: '', exitCode: '', additions: '', deletions: '', answers: [] };
	const history = answersOf(item);
	if (history) {
		const answers = history.entries.map((entry) => ({ key: entry.id, question: entry.question ?? '', text: [entry.text, ...entry.attachments.map((file) => file.name)].filter(Boolean).join('\n') }));
		return { ...empty, kind: 'answers', answers };
	}
	if (item.type === 'command_execution') {
		return { ...empty, kind: 'command', input: item.input, output: item.output ?? '', exitCode: item.exitCode === undefined ? '' : String(item.exitCode) };
	}
	if (item.type === 'file_change') {
		return { ...empty, kind: 'file', input: item.fileName, additions: String(item.additions ?? ''), deletions: String(item.deletions ?? '') };
	}
	const text = activity.workEntry.detail?.trim() ?? '';
	return text === '' ? null : { ...empty, kind: 'text', output: text };
}

type ActivityGroup = Extract<ThreadFeedEntry, { readonly type: 'activity-group' }>;
type ThreadRowItem = OrchestrationV2ThreadProjection['visibleTurnItems'][number];
type TodoList = Extract<OrchestrationV2TurnItem, { readonly type: 'todo_list' }>;

// The feed's own caches compare its entries by identity, so a part of a group stays the same object while its steps do.
const groupParts = new WeakMap<ThreadFeedActivity, ActivityGroup>();
const todoGroups = new WeakMap<ThreadRowItem, ActivityGroup>();

function partOf(group: ActivityGroup, activities: readonly ThreadFeedActivity[]): ActivityGroup {
	const first = activities[0]!;
	const known = groupParts.get(first);
	if (known && known.activities.length === activities.length && known.activities.every((each, at) => each === activities[at])) return known;
	const part = { ...group, id: first === group.activities[0] ? group.id : first.id, createdAt: first.createdAt, activities };
	groupParts.set(first, part);
	return part;
}

/** T3's web app shows the agent's task list where it wrote it: how far it is, and the task at hand. */
export function todoLabel(steps: TodoList['steps']): string {
	const done = steps.filter((step) => step.status === 'completed').length;
	const current = steps.find((step) => step.status === 'running') ?? steps.find((step) => step.status === 'pending');
	return `Tasks ${done}/${steps.length}${current ? ` · ${current.text}` : ''}`;
}

function todoGroup(row: ThreadRowItem, item: TodoList): ActivityGroup {
	const known = todoGroups.get(row);
	if (known) return known;
	const label = todoLabel(item.steps);
	const id = `todo:${item.id}`;
	const createdAt = DateTime.formatIso(item.startedAt ?? item.updatedAt);
	const steps = item.steps.map((step) => `${step.status === 'completed' ? '✓' : step.status === 'running' ? '→' : '○'} ${step.text}`).join('\n');
	const activity: ThreadFeedActivity = {
		id,
		createdAt,
		runId: item.runId,
		attemptId: null,
		summary: label,
		detail: null,
		canExpand: item.steps.length > 0,
		fetchesDetail: false,
		getFullDetail: () => steps,
		getCopyText: () => steps,
		icon: 'check',
		logo: null,
		toolLike: false,
		prominent: false,
		status: 'neutral',
		lifecycleStatus: 'completed',
		workEntry: { id, createdAt, label, tone: 'info', itemType: 'todo_list', detail: steps, toolLifecycleStatus: 'completed' },
		projectedItem: row,
	};
	const group: ActivityGroup = { type: 'activity-group', id, createdAt, runId: item.runId, activities: [activity] };
	todoGroups.set(row, group);
	return group;
}

/** The feed leaves task lists out, as T3's phone app does; here they stand between the steps they were written between. */
function withTodos(feed: readonly ThreadFeedEntry[], rows: readonly ThreadRowItem[]): readonly ThreadFeedEntry[] {
	const todos = rows.flatMap((row, at) => (row.item.type === 'todo_list' && row.item.steps.length > 0 ? [{ at, group: todoGroup(row, row.item) }] : []));
	if (todos.length === 0) return feed;
	const placeOf = new Map<string, number>(rows.map((row, at) => [row.item.id, at]));
	const result: ThreadFeedEntry[] = [];
	let next = 0;
	const addTodosBefore = (place: number) => {
		for (; next < todos.length && todos[next]!.at < place; next += 1) result.push(todos[next]!.group);
	};
	for (const entry of feed) {
		if (entry.type !== 'activity-group') {
			if (entry.type === 'message') addTodosBefore(placeOf.get(entry.message.projectedItem?.item.id ?? '') ?? 0);
			result.push(entry);
			continue;
		}
		let part: ThreadFeedActivity[] = [];
		const close = () => {
			if (part.length > 0) result.push(partOf(entry, part));
			part = [];
		};
		for (const activity of entry.activities) {
			const place = placeOf.get(activity.projectedItem.item.id) ?? 0;
			if (next < todos.length && todos[next]!.at < place) {
				close();
				addTodosBefore(place);
			}
			part.push(activity);
		}
		close();
	}
	addTodosBefore(rows.length);
	return result;
}

/** A stopped run says so on a line of its own, as in T3's web app; its phone feed counts it as one more update. */
function withStops(feed: readonly ThreadFeedEntry[]): readonly ThreadFeedEntry[] {
	return feed.flatMap<ThreadFeedEntry>((entry) => {
		if (entry.type !== 'activity-group') return [entry];
		const at = entry.activities.findIndex((activity) => activity.projectedItem.item.type === 'run_interrupt_result');
		if (at === -1 || entry.activities.length === 1) return [entry];
		const parts = [entry.activities.slice(0, at), entry.activities.slice(at, at + 1), entry.activities.slice(at + 1)];
		return parts.filter((part) => part.length > 0).map((part) => partOf(entry, part));
	});
}

const oneLine = (text: string) => text.trim().replace(/\s+/g, ' ');

/** What a lone thought says; the feed only names it "Thought". */
function thoughtIn(group: ActivityGroup | undefined): string {
	if (!group) return '';
	return formatThought(group.activities.map((activity) => activity.workEntry.detail ?? '').join(' '));
}

function formatThought(text: string): string {
	return oneLine(text.replaceAll('**', '')).slice(0, 400);
}

/** A path inside the agent's folder is named from that folder. */
function fromFolder(label: string, folder: string | null): string {
	if (!folder) return label;
	const root = folder.replace(/\/+$/, '');
	return label.replaceAll(`${root}/`, `${root.split('/').at(-1)}/`);
}

/** A folder that could not be prepared, or whose making was stopped, is tried again from its own row. */
function retryOf(item: OrchestrationV2TurnItem, projection: OrchestrationV2ThreadProjection): string {
	const isPreparation = item.type === 'run_interrupt_result' || (item.type === 'error' && item.failure.code === ORCHESTRATION_V2_WORKSPACE_PREPARATION_FAILURE_CODE);
	if (!isPreparation || item.runId === null) return '';
	return workspacePreparationRetryRunIds(projection.runs, projection.turnItems).has(item.runId) ? item.runId : '';
}

function problemEntry(key: string, activity: ThreadFeedActivity, { failure }: Extract<OrchestrationV2TurnItem, { type: 'error' }>, retry: string): TimelineEntry {
	const isLimit = failure.class === 'usage_limit';
	const until = failure.resetAt ? new Date(failure.resetAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
	const limit = until === '' ? 'Usage limit reached.' : `Usage limit reached. Retry after ${until}.`;
	return { ...EMPTY, key, kind: 'problem', text: isLimit ? limit : activity.workEntry.label, icon: 'circle-alert', isFailed: !isLimit, isNotice: isLimit, reason: isLimit ? '' : failure.message, retry };
}

function stepEntry(key: string, activity: ThreadFeedActivity, input: TimelineInput, isStep: boolean): TimelineEntry {
	const expanded = input.openRows.has(activity.id);
	const item = input.details.get(activity.projectedItem.item.id) ?? activity.projectedItem.item;
	if (item.type === 'error' && item.status === 'failed') return problemEntry(key, activity, item, retryOf(item, input.projection));
	const isStop = item.type === 'run_interrupt_result';
	const detail = activity.canExpand && !isStop ? detailOf(item, activity) : null;
	return {
		...EMPTY,
		key,
		kind: detail === null ? 'line' : 'step',
		text: isStop ? 'Run interrupted' : fromFolder(activity.workEntry.itemType === 'reasoning' ? formatThought(activity.workEntry.detail ?? 'Thought') : (activity.groupStandIn?.label ?? workEntryRowLabel(activity.workEntry, expanded)), input.folder),
		streaming: activity.live === true,
		icon: isStop ? 'circle-stop' : workEntryIconName(activity.workEntry),
		aside: isStop && item.message ? ` ${item.message}` : '',
		answer: answersOf(item)?.preview ?? '',
		isFailed: activity.status === 'failure',
		isNotice: item.type === 'system_notice',
		retry: retryOf(item, input.projection),
		isStep,
		opens: detail === null ? '' : activity.id,
		expanded: expanded && detail !== null,
		detail: expanded ? detail : null,
	};
}

/** The server shows the message itself, and has begun on it or was already at work. */
export function isDelivered(message: SentMessage, projection: OrchestrationV2ThreadProjection): boolean {
	if (!isShown(message, projection)) return false;
	return deriveThreadRuntime(projection)?.activeRunId != null || projection.runs.some((run) => run.userMessageId === message.id && run.status !== 'queued');
}

function isShown(message: SentMessage, projection: OrchestrationV2ThreadProjection): boolean {
	return projection.visibleTurnItems.some(({ item }) => item.type === 'user_message' && item.messageId === message.id);
}

/** What stands under a message until the server has its run: the agent that is started, or thinking. */
function startingLabel({ projection, providers, sending }: TimelineInput): string {
	const instanceId = ProviderInstanceId.make(sending?.instanceId || projection.thread.modelSelection.instanceId);
	const startup = pendingProviderStartup(projection, instanceId);
	if (startup === null) return 'Thinking';
	const provider = providers.find((each) => each.instanceId === instanceId);
	return presentProviderStarting({ instanceId, driver: provider?.driver, displayName: provider?.displayName, phase: startup.phase }).providerStartingLabel ?? 'Thinking';
}

/** The agent has begun, so what is left of the setup goes on behind it. */
export function hasBegun(projection: OrchestrationV2ThreadProjection, providers: ProviderDrivers): boolean {
	return deriveThreadActivityRun(projection, providers)?.startedAt != null;
}

export function timelineOf(input: TimelineInput): TimelineEntry[] {
	const entries = workFirst(conversationOf(input));
	const { setup, projection } = input;
	if (setup === null) return input.isMakingWorktree ? withoutLive(entries).map((entry) => (entry.kind === 'working' ? { ...entry, setup: 'making' } : entry)) : entries;
	const sentAt = projection.visibleTurnItems.flatMap(({ item }) => (item.type === 'user_message' ? [DateTime.formatIso(item.startedAt ?? item.updatedAt)] : []));
	const { at, isBehind, isWork, needsWorking } = setupPlace(setup, hasBegun(projection, input.providers), entries, sentAt);
	if (isBehind && setup.phase === 'running' && entries.some((entry) => entry.kind === 'working')) return entries.map((entry) => (entry.kind === 'working' ? { ...entry, setup: 'behind' } : entry));
	const row: TimelineEntry = { ...EMPTY, key: 'worktree-setup', kind: 'setup' };
	const placed = entries.toSpliced(at, 0, ...(needsWorking ? [workingEntry(Date.parse(setup.startedAt) - input.clockAhead), row] : [row]));
	if (!isWork) return placed;
	const isMaking = setup.phase === 'running' && !worktreeSetupAgentStarted(setup);
	return withoutLive(placed).map((entry) => (isMaking && entry.kind === 'working' ? { ...entry, setup: 'making' } : entry));
}

function withoutLive(entries: TimelineEntry[]): TimelineEntry[] {
	return entries.filter((entry) => entry.key !== LIVE_ACTIVITY_ROW_ID);
}

/** A turn's "Working for" or "Worked for" line stands right under its message, above what was noted before the agent began. */
function workFirst(entries: TimelineEntry[]): TimelineEntry[] {
	const placed: TimelineEntry[] = [];
	let turn = 0;
	for (const entry of entries) {
		const isWork = entry.kind === 'working' || entry.kind === 'fold';
		if (isWork && placed.slice(turn).every((each) => each.isNotice)) placed.splice(turn, 0, entry);
		else placed.push(entry);
		if (entry.kind === 'user') turn = placed.length;
	}
	return placed;
}

function conversationOf(input: TimelineInput): TimelineEntry[] {
	const { projection, cache, sending } = input;
	const latestRun = deriveThreadActivityRun(projection, input.providers);
	const runlessSince = deriveRunlessWorkStartedAt(projection);
	const workingSince = resolveThreadWorkingStartedAt({ latestRun, runtime: deriveThreadRuntime(projection) }) ?? runlessSince;
	const feed = withStops(withTodos(buildThreadFeed(projection.visibleTurnItems, { attempts: projection.attempts, nodes: projection.nodes, cache }), projection.visibleTurnItems));
	const groupOf = new Map<string, ActivityGroup>(feed.flatMap((entry) => (entry.type === 'activity-group' ? entry.activities.map((activity) => [`work-group:${activity.id}`, entry] as const) : [])));
	const rows = deriveThreadFeedPresentation(feed, latestRun, input.openRuns, input.openRows, workingSince, runlessSince !== null, cache);
	const entries: TimelineEntry[] = [];
	for (const row of rows) {
		switch (row.type) {
			case 'message':
				if (row.message.role === 'user') entries.push(userEntry(input, row.id, row.message.text, sentComments(row.message.context), row.message.context !== undefined, row.message.createdAt));
				else entries.push({ ...EMPTY, key: row.id, kind: 'assistant', text: row.message.text, streaming: row.message.streaming, arriving: input.arrivals.read(row.id, row.message.text, row.message.streaming), time: messageTime(row.message.updatedAt), markdown: input.code.read(row.id, input.readMarkdown(row.id, row.message.text)) });
				break;
			case 'run-fold':
				if (row.workingSince !== undefined) entries.push(workingEntry(Date.parse(row.workingSince) - input.clockAhead));
				else entries.push({ ...EMPTY, key: row.id, kind: 'fold', text: row.label, runId: row.runId, expanded: row.expanded });
				break;
			case 'thinking':
				entries.push(thinkingEntry(row.providerStartingLabel ?? row.label ?? 'Thinking'));
				break;
			case 'work-toggle':
				entries.push({
					...EMPTY,
					key: row.id,
					kind: 'step',
					text: fromFolder((!row.live && row.summaryKind === 'reasoning' && thoughtIn(groupOf.get(row.groupId))) || row.summary, input.folder),
					streaming: row.shimmer,
					icon: row.summaryToolIcon ?? row.toolSurface ?? toolGroupSummaryIconName(row.summaryKind),
					isFailed: row.hasFailure,
					thought: row.thought ?? '',
					opens: row.groupId,
					expanded: row.expanded,
				});
				break;
			case 'activity-group': {
				const isOnlyThoughts = row.activities.every((activity) => activity.workEntry.itemType === 'reasoning');
				if (isOnlyThoughts && row.id.startsWith('work-details:')) {
					entries.push({ ...EMPTY, key: row.id, kind: 'thoughts', text: row.activities.map((activity) => activity.workEntry.detail?.trim() ?? '').filter(Boolean).join('\n\n') });
					break;
				}
				for (const activity of row.activities) {
					const isAlone = activity.groupStandIn !== undefined;
					entries.push(stepEntry(isAlone ? row.id : `${row.id}:${activity.id}`, activity, input, activity.groupedToolDetail === true));
				}
				break;
			}
			default:
				break;
		}
	}
	hideTimes(entries);
	if (entries.length > 0) input.arrivals.shown();
	if (sending === null) return entries;
	if (!isShown(sending, projection)) entries.push(userEntry(input, sending.id, sending.text, sending.comments, sending.hasContext, new Date(sending.at + input.clockAhead).toISOString()));
	if (workingSince === null) entries.push(workingEntry(sending.at), thinkingEntry(startingLabel(input)));
	return entries;
}

/** Only the last answer of a run that is over has a time and a copy button, as in T3 Code. */
function hideTimes(entries: TimelineEntry[]): void {
	let isLast = !entries.some((entry) => entry.kind === 'working');
	for (let at = entries.length - 1; at >= 0; at -= 1) {
		const entry = entries[at]!;
		if (entry.kind === 'user') isLast = true;
		if (entry.kind !== 'assistant') continue;
		if (!isLast) entries[at] = { ...entry, time: '' };
		else moveFooter(entries, at);
		isLast = false;
	}
}

/** Steps that follow the last answer stand above its time and copy button, as in T3's attachTrailingToolGroupsToAssistant. */
function moveFooter(entries: TimelineEntry[], at: number): void {
	const answer = entries[at]!;
	let end = at + 1;
	while (entries[end]?.kind === 'step' || entries[end]?.kind === 'line') end += 1;
	if (entries.slice(at + 1, end).every((entry) => entry.icon === 'brain')) return;
	entries[at] = { ...answer, time: '' };
	entries.splice(end, 0, { ...EMPTY, key: `${answer.key}:footer`, kind: 'footer', text: answer.text, time: answer.time });
}

function workingEntry(since: number): TimelineEntry {
	return { ...EMPTY, key: 'working', kind: 'working', since, streaming: true };
}

function thinkingEntry(text: string): TimelineEntry {
	return { ...EMPTY, key: LIVE_ACTIVITY_ROW_ID, kind: 'line', text, icon: 'brain', streaming: true };
}
