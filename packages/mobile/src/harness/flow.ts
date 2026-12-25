import { isDeepStrictEqual } from 'node:util';
import { parseAllDocuments, stringify } from 'yaml';
import { backMenuChoice, flowSteps, type LadderRung } from '../../proofs/ladder.ts';
import { PROOF_APP_ID, PROOF_APP_ID_VARIABLE } from './proof-app.ts';
import { COUNTS_ARGUMENT, COUNTS_URL_VARIABLE, RELAYOUT_FAULT_ARGUMENT } from './checks/speed-budget.ts';

export type ProofFlowStep = {
	/** `launch`, or the step's `do` action (`tap`, `type`, `relaunch`, `wait`). */
	readonly action: string;
	/** No screenshot before the launch: no app is on screen yet. */
	readonly before: string | null;
	readonly after: string;
};

export type InstrumentedFlow = {
	readonly yaml: string;
	readonly steps: ReadonlyArray<ProofFlowStep>;
	/**
	 * For each top-level command of `yaml` in order: the step it belongs to and whether it is the rung's own, a screenshot,
	 * or (`backMenu`) the choice of the history menu's top entry that iOS opens when it reads the tap on Back as a hold.
	 */
	readonly commands: ReadonlyArray<{
		readonly step: number;
		readonly role: 'flow' | 'screenshot' | 'counts' | 'backMenu';
	}>;
	/** Set when the flow launches the app counting its work and reads the counts after every step. */
	readonly counts?: { readonly fault: boolean };
};

const pad = (index: number) => String(index).padStart(2, '0');

/** `command` with `launch` added to the arguments of each app launch in it. */
function withLaunchArguments(command: unknown, launch: Readonly<Record<string, string>>): unknown {
	if (command === 'launchApp') return { launchApp: { arguments: launch } };
	if (typeof command !== 'object' || command === null) return command;
	if ('launchApp' in command) {
		const options = command.launchApp as { arguments?: Record<string, unknown> };
		return { launchApp: { ...options, arguments: { ...options.arguments, ...launch } } };
	}
	if ('runFlow' in command) {
		const run = command.runFlow as { commands?: unknown[] };
		if (Array.isArray(run.commands))
			return { runFlow: { ...run, commands: run.commands.map((inner) => withLaunchArguments(inner, launch)) } };
	}
	return command;
}

/**
 * Checks that a rung's flow.yaml is the flow its expected.json renders to (so the flow checks every expected text), then
 * rewrites it for one platform run with a screenshot after each step and before each action.
 */
export function instrumentFlow(
	flowText: string,
	rung: LadderRung,
	source: string,
	app: { readonly navigationBar?: boolean } = {},
	counts?: { readonly fault: boolean },
): InstrumentedFlow {
	const documents = parseAllDocuments(flowText);
	if (!Array.isArray(documents) || documents.length !== 2) {
		throw new Error(`${source}: a flow is two YAML documents (config, then commands)`);
	}
	for (const document of documents) {
		if (document.errors.length > 0)
			throw new Error(`${source}: ${document.errors[0]!.message}`);
	}
	const config = documents[0]!.toJS() as Record<string, unknown> | null;
	const appId = config?.appId;
	if (appId !== `\${${PROOF_APP_ID_VARIABLE}}` && appId !== PROOF_APP_ID) {
		throw new Error(
			`${source}: appId must be \${${PROOF_APP_ID_VARIABLE}} or ${PROOF_APP_ID}, found ${JSON.stringify(appId)}`,
		);
	}
	const steps = flowSteps(rung, app);
	if (!isDeepStrictEqual(documents[1]!.toJS(), steps.flat())) {
		throw new Error(
			`${source}: the flow is not what expected.json renders to; run node packages/mobile/proofs/write-flows.ts`,
		);
	}

	const out: unknown[] = [];
	const roles: InstrumentedFlow['commands'][number][] = [];
	const push = (step: number, role: InstrumentedFlow['commands'][number]['role'], command: unknown) => {
		out.push(command);
		roles.push({ step, role });
	};
	// Text, not a boolean: Maestro passes no boolean launch argument to an iOS app.
	const launch = counts && { [COUNTS_ARGUMENT]: 'true', ...(counts.fault && { [RELAYOUT_FAULT_ARGUMENT]: 'true' }) };
	const named = steps.map((commands, index): ProofFlowStep => {
		const action = index === 0 ? 'launch' : Object.keys(rung.steps[index]!.do!)[0]!;
		const before = index > 0 ? `${pad(index)}-${action}-before` : null;
		const after = `${pad(index)}-${action}-after`;
		if (index > 0) push(index, 'screenshot', { takeScreenshot: before });
		for (const command of commands)
			push(
				index,
				isDeepStrictEqual(command, backMenuChoice()) ? 'backMenu' : 'flow',
				launch ? withLaunchArguments(command, launch) : command,
			);
		push(index, 'screenshot', { takeScreenshot: after });
		// Maestro waits for the harness's answer, which it gives once it has read the host's totals after this step.
		if (launch) push(index, 'counts', { evalScript: `\${http.get(${COUNTS_URL_VARIABLE} + '/${index}').status}` });
		return { action, before, after };
	});
	// Maestro reads no YAML aliases, which the writer makes for a command repeated by reference (a second Back).
	return {
		yaml: `${stringify(config)}---\n${stringify(out, { aliasDuplicateObjects: false })}`,
		steps: named,
		commands: roles,
		...(counts && { counts }),
	};
}
