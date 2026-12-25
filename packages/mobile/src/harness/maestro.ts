import {
	copyFileSync,
	existsSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { exec } from './exec.ts';
import type { InstrumentedFlow } from './flow.ts';
import { PROOF_APP_ID, PROOF_APP_ID_VARIABLE, type ProofPlatform } from './proof-app.ts';
import { COUNTS_URL_VARIABLE, type HostCounts } from './checks/speed-budget.ts';

export type FlowFailure = {
	readonly step: number;
	readonly action: string;
	/** `flow`: one of the rung's own commands (its action or an expected.json check) failed. */
	readonly role: 'flow' | 'screenshot' | 'counts' | 'backMenu' | 'unknown';
	/** The Maestro command that failed, as Maestro records it (`assertConditionCommand`, `tapOnElement`...). */
	readonly command?: string;
	readonly message: string;
};

export type FlowResult = {
	readonly failure: FlowFailure | null;
	readonly seconds: number;
	/** For a flow that reads the host's counts: the totals read after each step, or why they could not be. */
	readonly counts?: ReadonlyArray<HostCounts | string | undefined>;
	/** The steps whose tap on Back iOS read as a hold, opening the history menu, whose top entry the flow then chose. */
	readonly backMenu?: ReadonlyArray<number>;
};

/** Serves the flow's counts reads on a free local port: each `GET /<step>` reads the host's totals before Maestro goes on. */
async function countsServer(read: () => Promise<HostCounts>) {
	const reads: Array<HostCounts | string | undefined> = [];
	const server = createServer((request, response) => {
		const step = Number((request.url ?? '').slice(1));
		read().then(
			(counts) => (reads[step] = counts),
			(error: unknown) => (reads[step] = error instanceof Error ? error.message : String(error)),
		).finally(() => response.end('read'));
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	const { port } = server.address() as AddressInfo;
	return {
		url: `http://127.0.0.1:${port}`,
		reads,
		close: () => new Promise<void>((resolve) => server.close(() => resolve())),
	};
}

export type CommandRecord = {
	readonly command: Record<string, unknown>;
	readonly metadata: {
		readonly status: string;
		readonly depth?: number;
		readonly error?: { readonly message?: string };
	};
};

/** Commands Maestro records before the flow's own: variable definitions and the config header. */
const SETUP_COMMANDS = new Set(['defineVariablesCommand', 'applyConfigurationCommand']);

/** The steps whose history-menu choice ran: Maestro records SKIPPED for a `runFlow` whose condition does not hold. */
export function backMenuSteps(
	records: ReadonlyArray<CommandRecord>,
	flow: Pick<InstrumentedFlow, 'commands'>,
): number[] {
	return topLevel(records).flatMap((record, index) => {
		const owner = flow.commands[index];
		return owner?.role === 'backMenu' && record.metadata.status === 'COMPLETED' ? [owner.step] : [];
	});
}

/** The flow's own top-level commands in the order Maestro ran them, without the setup Maestro records first. */
const topLevel = (records: ReadonlyArray<CommandRecord>) =>
	records.filter(
		(record) =>
			(record.metadata.depth ?? 0) === 0 && !SETUP_COMMANDS.has(Object.keys(record.command)[0]!),
	);

/**
 * Runs an instrumented flow on one device, copies its before/after screenshots to `screenshotDir`, and names the first
 * failing step from Maestro's own command record (commands.json), not from its console text.
 */
export async function runFlow(input: {
	readonly platform: ProofPlatform;
	readonly device: string;
	readonly flow: InstrumentedFlow;
	readonly flowName: string;
	readonly workDir: string;
	readonly screenshotDir: string;
	/** Maestro reinstalls its driver app before every run unless told not to: once per device per session is enough (about 9 s an iOS run). */
	readonly reinstallDriver?: boolean;
	/** For a flow that reads the host's counts: reads the totals the installed app wrote. */
	readonly readCounts?: () => Promise<HostCounts>;
}): Promise<FlowResult> {
	const started = performance.now();
	const outDir = join(input.workDir, 'maestro');
	rmSync(input.workDir, { recursive: true, force: true });
	mkdirSync(outDir, { recursive: true });
	const flowFile = join(input.workDir, `${input.flowName}.yaml`);
	writeFileSync(flowFile, input.flow.yaml);
	if (input.flow.counts && !input.readCounts) throw new Error(`${input.flowName}: the flow reads the host's counts, and no reader was given`);
	const counts = input.flow.counts && input.readCounts ? await countsServer(input.readCounts) : undefined;
	const run = await exec(
		'maestro',
		[
			'--device',
			input.device,
			'test',
			...(input.reinstallDriver === false ? ['--no-reinstall-driver'] : []),
			'-e',
			`${PROOF_APP_ID_VARIABLE}=${PROOF_APP_ID}`,
			...(counts ? ['-e', `${COUNTS_URL_VARIABLE}=${counts.url}`] : []),
			'--test-output-dir',
			outDir,
			flowFile,
		],
		{ allowFailure: true, timeoutMs: 600_000 },
	).finally(() => counts?.close());
	const runs = existsSync(outDir) ? readdirSync(outDir) : [];
	const flowOut = runs.length === 1 ? join(outDir, runs[0]!, input.flowName) : null;

	rmSync(input.screenshotDir, { recursive: true, force: true });
	mkdirSync(input.screenshotDir, { recursive: true });
	const shots = flowOut ? join(flowOut, 'takeScreenshot') : null;
	if (shots && existsSync(shots)) {
		for (const shot of readdirSync(shots))
			copyFileSync(join(shots, shot), join(input.screenshotDir, shot));
	}

	let failure: FlowFailure | null = null;
	let backMenu: number[] = [];
	const recordFile = flowOut ? join(flowOut, 'commands.json') : null;
	if (recordFile && existsSync(recordFile)) {
		const all = JSON.parse(readFileSync(recordFile, 'utf8')) as CommandRecord[];
		backMenu = backMenuSteps(all, input.flow);
		const records = topLevel(all);
		const failedAt = records.findIndex((record) => record.metadata.status === 'FAILED');
		if (failedAt >= 0) {
			const role = input.flow.commands[failedAt];
			const step = role?.step ?? -1;
			failure = {
				step,
				action: input.flow.steps[step]?.action ?? 'unknown',
				role: role?.role ?? 'unknown',
				command: Object.keys(records[failedAt]!.command)[0],
				message: records[failedAt]!.metadata.error?.message ?? 'no message recorded',
			};
			const failureShots = join(flowOut!, 'screenshots');
			if (existsSync(failureShots)) {
				for (const shot of readdirSync(failureShots)) {
					copyFileSync(
						join(failureShots, shot),
						join(input.screenshotDir, `${String(step).padStart(2, '0')}-failure.png`),
					);
				}
			}
		}
	}
	if (!failure && run.code !== 0) {
		failure = {
			step: -1,
			action: 'unknown',
			role: 'unknown',
			message: `maestro exited ${run.code}\n${run.stdout}${run.stderr}`.trim(),
		};
	}
	return {
		failure,
		seconds: (performance.now() - started) / 1000,
		...(counts && { counts: counts.reads }),
		...(backMenu.length > 0 && { backMenu }),
	};
}
