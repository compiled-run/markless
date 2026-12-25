import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import { createThreadFeedCache } from '@t3tools/client-runtime/work-log/thread-feed';
import { ORCHESTRATION_V2_WORKSPACE_PREPARATION_FAILURE_CODE, type OrchestrationV2ThreadProjection } from '@t3tools/contracts';
import * as DateTime from 'effect/DateTime';
import { initializeGT } from 'gt-i18n';
import { elapsed, elapsedShort } from '../lib/git-rules.ts';
import { markdownReader } from '../lib/markdown.ts';
import { withQuotes } from '../lib/terminal-quotes.ts';
import { arrivals, isDelivered, type SentMessage, timelineOf, todoLabel } from '../lib/timeline.ts';

void initializeGT({ defaultLocale: 'en', locales: ['en'] });

const FOLDER = '/home/me/demo';
const at = (ms: number) => DateTime.makeUnsafe(1_000_000 + ms);

function item(id: string, type: string, over: object) {
	const base = { id, type, runId: 'run-1', status: 'completed', title: null, ordinal: 1, startedAt: at(0), updatedAt: at(0), completedAt: at(0), providerTurnId: null, nodeId: null };
	return { visibility: 'visible', sourceThreadId: 'thread', sourceItemId: id, item: { ...base, ...over } };
}
const asked = item('turn-item:message-1', 'user_message', { messageId: 'message-1', text: 'Please', attachments: [], inputIntent: 'turn_start', createdBy: 'user', creationSource: 'web' });
const thought = item('thought', 'reasoning', { text: 'First **this**. Then that.', streaming: false });
const todo = item('todo', 'todo_list', { steps: [{ id: 'a', text: 'Read', status: 'completed' }, { id: 'b', text: 'Write', status: 'running' }] });
const edited = item('edit', 'file_change', { operation: 'edit', fileName: `${FOLDER}/src/math.ts`, additions: 4, deletions: 0 });

/** Only the parts of a thread that the feed rules read. */
function thread(rows: readonly object[], runs: readonly object[], sessions: readonly object[] = []): OrchestrationV2ThreadProjection {
	const shape: unknown = {
		thread: { id: 'thread', providerInstanceId: 'replay', modelSelection: { instanceId: 'replay', model: 'showcase' }, activeProviderThreadId: null, lineage: {}, pullRequests: [] },
		visibleTurnItems: rows,
		turnItems: [],
		runs,
		attempts: [],
		nodes: [],
		messages: [],
		providerSessions: sessions,
		providerThreads: [],
		providerTurns: [],
		subagents: [],
		runtimeRequests: [],
		updatedAt: at(0),
	};
	return shape as OrchestrationV2ThreadProjection;
}
const run = (status: string) => ({ id: 'run-1', ordinal: 1, status, userMessageId: 'message-1', providerInstanceId: 'replay', requestedAt: at(0), startedAt: at(0), completedAt: status === 'completed' ? at(5200) : null, activeAttemptId: null });
const live = [{ providerInstanceId: 'replay', status: 'ready', driver: 'replay', lastError: null }];
const mine: SentMessage = { threadId: 'thread', id: 'message-1', text: 'Please', comments: [], hasContext: false, at: 7, instanceId: '' };

function timeline(projection: OrchestrationV2ThreadProjection, over: { readonly sending?: SentMessage; readonly openRuns?: ReadonlySet<never>; readonly openRows?: ReadonlySet<string>; readonly clockAhead?: number } = {}) {
	return timelineOf({
		projection,
		details: new Map(),
		openRuns: new Set(),
		openRows: new Set(),
		sending: null,
		setup: null,
		providers: [],
		folder: FOLDER,
		clockAhead: 0,
		cache: createThreadFeedCache(),
		readMarkdown: markdownReader(),
		readTyped: markdownReader('user'),
		code: { read: (_key, blocks) => blocks },
		arrivals: arrivals(),
		...over,
	});
}

describe('a message on its way', () => {
	test('stands in the conversation at once, with a timer and the agent that starts', () => {
		const rows = timeline(thread([], []), { sending: mine });
		assert.deepEqual(rows.map((row) => [row.key, row.kind, row.text]), [['message-1', 'user', 'Please'], ['working', 'working', ''], ['live-activity-row', 'line', 'Starting']]);
		assert.equal(rows[1]?.since, 7);
	});

	test('says Thinking when the agent already runs', () => {
		assert.equal(timeline(thread([], [], live), { sending: mine }).at(-1)?.text, 'Thinking');
	});

	test('is not shown twice once the server shows it, and keeps its key', () => {
		const rows = timeline(thread([asked], [], live), { sending: mine });
		assert.deepEqual(rows.map((row) => row.key), ['message-1', 'working', 'live-activity-row']);
	});

	test('is delivered when its run has begun, not while it waits in line', () => {
		assert.equal(isDelivered(mine, thread([], [run('running')])), false);
		assert.equal(isDelivered(mine, thread([asked], [run('queued')])), false);
		assert.equal(isDelivered(mine, thread([asked], [run('running')])), true);
	});
});

describe('a run', () => {
	test('shows a timer on this computer\'s clock and each step while it works', () => {
		const rows = timeline(thread([asked, thought, todo, edited], [run('running')], live), { clockAhead: 400 });
		assert.equal(rows[1]?.kind, 'working');
		assert.equal(rows[1]?.since, 1_000_000 - 400);
		assert.deepEqual(rows.slice(2, 5).map((row) => row.text), ['First this. Then that.', 'Tasks 1/2 · Write', 'Edited demo/src/math.ts']);
	});

	test('folds its steps when it ends', () => {
		const rows = timeline(thread([asked, thought, todo, edited], [run('completed')], live));
		assert.equal(rows.some((row) => row.kind === 'working'), false);
	});
});

test('a stopped run says so on its own line, under the steps before it', () => {
	const command = item('command', 'command_execution', { input: 'vp test run', output: '', exitCode: 0 });
	const stop = item('stop', 'run_interrupt_result', { message: 'Stopped by user' });
	const rows = timeline(thread([asked, edited, command, stop], [run('interrupted')]));
	assert.deepEqual(rows.slice(-1).map((row) => [row.kind, row.text, row.aside, row.icon, row.opens]), [['line', 'Run interrupted', ' Stopped by user', 'circle-stop', '']]);
	assert.equal(rows.filter((row) => /update/.test(row.text)).length, 0);
});

test('the time and copy button of an answer stand under the steps that followed it', () => {
	const answer = item('answer', 'assistant_message', { messageId: 'answer', text: 'So far', streaming: false });
	const command = item('command', 'command_execution', { input: 'vp test run', output: '', exitCode: 0 });
	const stop = item('stop', 'run_interrupt_result', { message: 'Stopped by user' });
	const rows = timeline(thread([asked, answer, command, stop], [run('interrupted')])).slice(1);
	assert.deepEqual(rows.map((row) => [row.kind, row.kind === 'step' ? '' : row.text, row.time !== '']), [['assistant', 'So far', false], ['step', '', false], ['line', 'Run interrupted', false], ['footer', 'So far', true]]);
});

test('a task list says how far it is and the task at hand', () => {
	const step = (status: 'completed' | 'pending') => ({ id: status, text: status, status });
	assert.equal(todoLabel([step('completed'), step('pending')]), 'Tasks 1/2 · pending');
	assert.equal(todoLabel([step('completed')]), 'Tasks 1/1');
});

test('the short clock drops the seconds after a minute', () => {
	assert.deepEqual([elapsedShort(0, 59_900), elapsedShort(0, 61_000), elapsedShort(0, 3_720_000), elapsed(0, 61_000)], ['59s', '1m', '1h 2m', '1m 1s']);
});

describe('an answer that arrives', () => {
	test('is marked when it starts or grows on screen, and stays marked once it is done', () => {
		const seen = arrivals();
		assert.equal(seen.read('open', 'Half', true), false, 'it stood there when the conversation opened');
		seen.shown();
		assert.equal(seen.read('open', 'Half', true), false);
		assert.equal(seen.read('open', 'Half an answer', true), true);
		assert.equal(seen.read('open', 'Half an answer.', false), true);
		assert.equal(seen.read('new', 'First', true), true);
		assert.equal(seen.read('whole', 'All of it', false), false);
	});
});

test('lines from a terminal are named in the message, not shown as a link', () => {
	const quote = { id: 'q', terminalId: 't', terminalLabel: 'Terminal 1', lineStart: 2, lineEnd: 3, text: 'out' };
	const rows = timeline(thread([], []), { sending: { ...mine, text: withQuotes('Why?', [quote]), hasContext: true } });
	assert.equal(rows[0]?.text, 'Terminal 1 lines 2-3\n\nWhy?');
});

test('a question that was answered shows the answer behind it, and both in full once opened', () => {
	const options = [{ value: 'strict', label: 'Strict schemas' }, { value: 'free', label: 'UI flexibility' }];
	const asked2 = item('question', 'user_input_request', {
		requestId: 'request-1',
		questions: [{ id: 'q', header: 'Fixture', question: 'Which one?', options, multiSelect: false }],
		questionAnswer: { requestId: 'request-1', answers: { q: 'free' }, questionTextById: { q: 'Which one?' }, attachmentsByQuestionId: {} },
	});
	const find = (openRows: ReadonlySet<string>) => timeline(thread([asked, asked2], [run('running')], live), { openRows }).find((row) => row.answer !== '');
	const closed = find(new Set());
	assert.deepEqual([closed?.kind, closed?.text, closed?.answer, closed?.detail], ['step', 'Which one?', 'UI flexibility', null]);
	assert.deepEqual(find(new Set([closed!.opens]))?.detail?.answers, [{ key: 'q', question: 'Which one?', text: 'UI flexibility' }]);
});

test('a worktree that could not be made says why, and its run can be tried again', () => {
	const failure = { class: 'provider_error', code: ORCHESTRATION_V2_WORKSPACE_PREPARATION_FAILURE_CODE, message: 'fatal: invalid reference: nope' };
	const error = item('error', 'error', { status: 'failed', title: 'Workspace preparation failed', failure });
	const failed = { ...run('failed'), startedAt: null, workspacePreparation: { type: 'worktree' } };
	const rows = (runs: readonly object[]) => timeline({ ...thread([asked, error], runs), turnItems: [error.item] } as never);
	const row = rows([failed]).find((each) => each.kind === 'problem');
	assert.deepEqual([row?.reason, row?.retry, row?.isFailed], ['fatal: invalid reference: nope', 'run-1', true]);
	assert.equal(rows([{ ...failed, workspacePreparation: undefined }]).find((each) => each.kind === 'problem')?.retry, '');
});

test('a used-up limit is a notice that says when it ends, without a way to try again', () => {
	const error = item('error', 'error', { status: 'failed', failure: { class: 'usage_limit', message: 'limit', resetAt: '2030-01-02T03:04:00Z' } });
	const row = timeline(thread([asked, error], [run('failed')])).find((each) => each.kind === 'problem');
	assert.match(row?.text ?? '', /^Usage limit reached\. Retry after .*2030.*\.$/);
	assert.deepEqual([row?.isNotice, row?.isFailed, row?.reason, row?.retry], [true, false, '', '']);
});
