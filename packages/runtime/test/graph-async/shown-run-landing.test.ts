import { expect, test } from 'vitest';
import { createAsyncComputedPlane } from '../../src/graph-async.ts';
import { createHeldInputsPlane } from '../../src/graph-held.ts';
import { createDerivedReconcilePlane } from '../../src/graph-reconcile.ts';
import { createRuntimeGraph } from '../../src/index.ts';

// `tasks` is keyed by the member `account` answers and by a filter list. A run on the inputs the screen shows can land
// before or after the account it waits on settles, and either order ends with the value settled.

type Run = {
	readonly key: unknown;
	readonly resolve: (value: unknown) => void;
	readonly reject: (error: unknown) => void;
};

const turn = () => new Promise((resolve) => setTimeout(resolve, 0));

function scripted() {
	const runs: Run[] = [];
	return {
		runs,
		run: ({ key }: { key: unknown }) =>
			new Promise((resolve, reject) => runs.push({ key, resolve, reject })),
	};
}

function tasksGraph(options: { arm?: true; reconcile?: true } = {}) {
	const account = scripted();
	const tasks = scripted();
	const graph = createRuntimeGraph({
		cells: [{ graphNodeId: 'state:hidden', value: [] }],
		asyncComputed: [
			{
				graphNodeId: 'computed:account',
				dependencies: [],
				key: () => 'account',
				run: account.run,
				initialSnapshot: { status: 'fulfilled', version: 1, key: 'account', value: { id: 1 } },
			},
			{
				graphNodeId: 'computed:tasks',
				dependencies: [
					{ graphNodeId: 'computed:account', path: ['value', 'id'] },
					{ graphNodeId: 'state:hidden', path: [] },
				],
				key: (read: (id: string, path?: string[]) => unknown) => [
					read('computed:account', ['value', 'id']),
					read('state:hidden'),
				],
				run: tasks.run,
				// The key of a served value is a copy, as it came through the payload.
				initialSnapshot: { status: 'fulfilled', version: 1, key: [1, []], value: 'served' },
			},
		],
		async: createAsyncComputedPlane,
		held: createHeldInputsPlane,
		...(options.reconcile && { reconcile: createDerivedReconcilePlane }),
	} as never);
	if (options.arm) graph.gateArms!(() => true);
	const plane = graph.asyncPlane!()!;
	const shown = () => graph.read('computed:tasks', []) as { status: string; value: unknown };
	/** Re-asks both values, as a save's reload does; answers whether that reload is over. */
	const reload = () => {
		let landed = false;
		void plane
			.refreshAfterWrite(new Map([...plane.nodes].map(([id, node]) => [id, node.version])))
			.then(() => (landed = true));
		return () => landed;
	};
	const hide = (ids: number[]) =>
		graph.write({ graphNodeId: 'state:hidden', path: [], value: ids });
	const answerTasks = async (value: unknown) => {
		for (let at = 0; at < tasks.runs.length; at++) {
			tasks.runs[at]!.resolve(value);
			await turn();
		}
	};
	return { graph, account, tasks, shown, reload, hide, answerTasks };
}

test('the first reload after the page was served asks a value once, though its key holds a list', async () => {
	const { account, tasks, shown, reload, answerTasks } = tasksGraph();
	const landed = reload();
	await turn();
	expect(tasks.runs).toHaveLength(0);
	account.runs[0]!.resolve({ id: 1 });
	await turn();
	expect(tasks.runs).toHaveLength(1);
	await answerTasks('saved');
	expect(shown()).toMatchObject({ status: 'fulfilled', value: 'saved' });
	expect(landed()).toBe(true);
});

const graphs = [{}, { arm: true }, { reconcile: true }, { arm: true, reconcile: true }] as const;
const answers = ['early', 'served'];
test.each(graphs.flatMap((options) => answers.map((answer) => [options, answer] as const)))(
	'a run on the shown inputs that lands after its input settled settles too: %o, answer %s',
	async (options, answer) => {
		const { graph, account, tasks, shown, reload, hide, answerTasks } = tasksGraph(options);
		hide([7]);
		const landed = reload();
		await graph.flush();
		await turn();
		// The write ended an arm's first run until the pass decided the arm, so that one starts again.
		expect(tasks.runs).toHaveLength('arm' in options ? 2 : 1);
		account.runs[0]!.resolve({ id: 1 });
		await turn();
		await answerTasks(answer);
		expect(shown()).toMatchObject({ status: 'fulfilled', value: answer });
		expect(landed()).toBe(true);
	},
);

test.each(['before', 'after'])(
	"a run on the shown inputs that lands %s its input's reload fails is not left loading",
	async (order) => {
		const { graph, account, tasks, shown, reload, hide, answerTasks } = tasksGraph();
		hide([7]);
		reload();
		await graph.flush();
		await turn();
		if (order === 'before') tasks.runs[0]!.resolve('early');
		await turn();
		account.runs[0]!.reject(new Error('offline'));
		await turn();
		await answerTasks('early');
		expect(shown().status).not.toBe('pending');
	},
);

test('a value waiting on an input whose reload fails is not left loading', async () => {
	const { account, shown, reload, answerTasks } = tasksGraph();
	reload();
	await turn();
	account.runs[0]!.reject(new Error('offline'));
	await turn();
	await answerTasks('early');
	expect(shown().status).not.toBe('pending');
});
