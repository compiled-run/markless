import { parseAllDocuments } from 'yaml';
import { describe, expect, it } from 'vitest';
import { renderFlow, type LadderRung } from '../../proofs/ladder.ts';
import { readProofExpected } from '../../src/harness/checks/expected.ts';
import { instrumentFlow } from '../../src/harness/flow.ts';
import {
	checkSpeedBudget,
	parseHostCounts,
	recordSpeedBudget,
	speedVerdict,
	stepCounts,
	type HostCounts,
	type SpeedBudget,
} from '../../src/harness/checks/speed-budget.ts';

const rung: LadderRung = readProofExpected(
	{
		rung: 'Y-test',
		name: 'a page, a tap, a relaunch',
		start: '/cart',
		steps: [
			{ visible: ['Cart'] },
			{ do: { tap: 'Add' }, visible: ['1 item'] },
			{ do: { relaunch: true }, visible: ['Cart'] },
		],
	},
	'expected.json',
);
const flow = renderFlow('y-test', rung);
const commandsOf = (yaml: string) => parseAllDocuments(yaml)[1]!.toJS() as unknown[];
const steps = instrumentFlow(flow, rung, 'flow.yaml').steps;
const host = (process: number, dragonCalls: number, entriesBuilt: number, pages = 1): HostCounts => ({
	process,
	work: { dragonCalls, entriesBuilt },
	events: { pages, data: 0 },
});

describe('instrumentFlow with counts', () => {
	it('launches with the counts argument and reads the counts after every step', () => {
		const instrumented = instrumentFlow(flow, rung, 'flow.yaml', {}, { fault: false });
		const commands = commandsOf(instrumented.yaml);
		expect(commands).toContainEqual({ launchApp: { arguments: { route: '/cart', 'markless-counts': 'true' } } });
		expect(commands).toContainEqual({ launchApp: { arguments: { 'markless-counts': 'true' } } });
		expect(commands).not.toContain('launchApp');
		const reads = commands.flatMap((command, at) => (instrumented.commands[at]!.role === 'counts' ? [command] : []));
		expect(reads).toEqual([0, 1, 2].map((step) => ({ evalScript: `\${http.get(COUNTS_URL + '/${step}').status}` })));
		// Each read follows its step's screenshot, so it reads what the step did once the page settled.
		const readAt = instrumented.commands.findIndex((command) => command.role === 'counts');
		expect(commands[readAt - 1]).toEqual({ takeScreenshot: '00-launch-after' });
		expect(instrumented.counts).toEqual({ fault: false });
	});

	it('plants the relayout fault in every launch when asked', () => {
		const commands = commandsOf(instrumentFlow(flow, rung, 'flow.yaml', {}, { fault: true }).yaml);
		const launches = commands.filter((command) => typeof command === 'object' && command !== null && 'launchApp' in command);
		expect(launches).toHaveLength(2);
		for (const launch of launches)
			expect(launch).toMatchObject({ launchApp: { arguments: { 'markless-counts': 'true', 'markless-fault-relayout': 'true' } } });
	});

	it('leaves a flow without counts as it was', () => {
		const instrumented = instrumentFlow(flow, rung, 'flow.yaml');
		expect(instrumented.counts).toBeUndefined();
		expect(instrumented.commands.some((command) => command.role === 'counts')).toBe(false);
	});
});

describe('stepCounts', () => {
	it('takes each step as the difference from the step before, and a relaunched process from zero', () => {
		const counted = stepCounts(steps, [host(7, 3, 4), host(7, 4, 4), host(9, 2, 3)]);
		expect(counted.problems).toEqual([]);
		expect(counted.steps).toEqual([
			{ step: '00-launch', work: { dragonCalls: 3, entriesBuilt: 4 }, events: { pages: 1, data: 0 } },
			{ step: '01-tap', work: { dragonCalls: 1, entriesBuilt: 0 }, events: { pages: 0, data: 0 } },
			{ step: '02-relaunch', work: { dragonCalls: 2, entriesBuilt: 3 }, events: { pages: 1, data: 0 } },
		]);
	});

	it('names a step whose counts were not read', () => {
		const counted = stepCounts(steps, [host(7, 3, 4), 'the app wrote no markless-counts.json']);
		expect(counted.problems).toEqual([
			"01-tap: the host's counts were not read (the app wrote no markless-counts.json)",
			"02-relaunch: the host's counts were not read (no read after this step)",
		]);
	});

	it('refuses a counts file it cannot check', () => {
		expect(() => parseHostCounts('{"process":1,"work":{"dragonCalls":-1},"events":{}}')).toThrow("not a host's counts");
		expect(parseHostCounts('{"process":1,"work":{"dragonCalls":2},"events":{"pages":1}}').work).toEqual({ dragonCalls: 2 });
	});
});

describe('the speed budget', () => {
	const today = [host(7, 3, 4), host(7, 4, 4), host(9, 2, 3)];
	const budget = recordSpeedBudget([{ platform: 'ios', steps: stepCounts(steps, today).steps }]);

	it('records each step at the most work any run did', () => {
		const other = stepCounts(steps, [host(7, 2, 5), host(7, 3, 5), host(9, 2, 3)]).steps;
		expect(recordSpeedBudget([
			{ platform: 'ios', steps: stepCounts(steps, today).steps },
			{ platform: 'ios', steps: other },
		])).toEqual({
			ios: [
				{ step: '00-launch', dragonCalls: 3, entriesBuilt: 5 },
				{ step: '01-tap', dragonCalls: 1, entriesBuilt: 0 },
				{ step: '02-relaunch', dragonCalls: 2, entriesBuilt: 3 },
			],
		});
	});

	it('records nothing, rather than an empty budget, from no runs', () => {
		expect(() => recordSpeedBudget([])).toThrow('no run to record a speed budget from');
	});

	it('passes today’s counts', () => {
		expect(checkSpeedBudget(budget, 'ios', stepCounts(steps, today).steps)).toEqual({ failures: [], under: [] });
	});

	it('fails the planted relayout fault, which lays out twice wherever a step laid out', () => {
		const faulted = stepCounts(steps, [host(7, 6, 4), host(7, 8, 4), host(9, 4, 3)]).steps;
		const verdict = speedVerdict({ steps, reads: [host(7, 6, 4), host(7, 8, 4), host(9, 4, 3)], platform: 'ios', budget });
		expect(verdict.steps).toEqual(faulted);
		expect(verdict.failure).toEqual({
			step: -1,
			action: 'speed-budget',
			role: 'unknown',
			message: [
				'00-launch: 6 dragonCalls, the budget is 3',
				'01-tap: 2 dragonCalls, the budget is 1',
				'02-relaunch: 4 dragonCalls, the budget is 2',
			].join('\n'),
		});
	});

	it('names the steps that did less work than recorded, without failing', () => {
		const fewer = stepCounts(steps, [host(7, 3, 4), host(7, 3, 4), host(9, 2, 3)]).steps;
		expect(checkSpeedBudget(budget, 'ios', fewer)).toEqual({ failures: [], under: ['01-tap: 0 dragonCalls, the budget is 1'] });
	});

	it('fails a budget for other steps, another phone, or work the host does not count', () => {
		const counted = stepCounts(steps, today).steps;
		expect(checkSpeedBudget(budget, 'android', counted).failures).toEqual(['speed-budget.json has no budget for android']);
		const shorter: SpeedBudget = { ios: budget.ios!.slice(0, 2) };
		expect(checkSpeedBudget(shorter, 'ios', counted).failures[0]).toContain('budgets the steps 00-launch, 01-tap on ios');
		const more: SpeedBudget = { ios: budget.ios!.map((step) => ({ ...step, planParses: 1 })) };
		expect(checkSpeedBudget(more, 'ios', counted).failures[0]).toBe('00-launch: the host counts no planParses, which the budget limits');
	});

	it('checks no budget when a run only reads counts, but still fails a missing read', () => {
		expect(speedVerdict({ steps, reads: today, platform: 'android' }).failure).toBeNull();
		expect(speedVerdict({ steps, reads: today.slice(0, 2), platform: 'android' }).failure?.message).toContain('02-relaunch');
	});
});
