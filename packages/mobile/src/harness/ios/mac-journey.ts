// A ladder journey on the Mac app: the steps of an expected.json as the Mac shell plays them (MacJourney in shells/ios), each
// step's action, then its looks polled until they hold or the step's time runs out, as Maestro waits for a view.
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
	CAMERA_STATE_ID,
	callsText,
	DEVICE_CALLS_ID,
	ENGINE_STARTS_ID,
	engineStartsText,
	MICROPHONE_STATE_ID,
	type LadderAction,
	type LadderRung,
	type LadderStep,
	type LadderText,
} from '../../../proofs/ladder.ts';

/** What the Mac shell does before a step's looks. */
export type MacAction =
	| { readonly tap: LadderText }
	| { readonly type: { readonly field: string; readonly text: string; readonly append: boolean } }
	| { readonly submit: string }
	| { readonly erase: string };

/**
 * One look: on screen or not, shown but not enabled, below another, beside the window buttons and under none, a field's value,
 * or a test label's text by its id.
 */
export type MacCheck =
	| { readonly visible: LadderText }
	| { readonly absent: LadderText }
	| { readonly disabled: LadderText }
	| { readonly below: LadderText; readonly under: LadderText }
	| { readonly clearOfWindowControls: string }
	| { readonly field: string; readonly value: string }
	| { readonly label: string; readonly text: string };

export type MacStep = {
	readonly do?: MacAction;
	readonly checks: readonly MacCheck[];
	/** How long the step's looks may take to hold, in ms. */
	readonly timeout: number;
};

export type MacStepReport = { readonly step: number; readonly passed: boolean; readonly failures: readonly string[] };

/** How long a step waits for its looks, as the phone journeys' web column waits. */
export const MAC_STEP_TIMEOUT = 30_000;

/** The size a journey's window opens at: the phone the style exports lay out for, as the ladder's web column uses. */
export const MAC_JOURNEY_SIZE = { width: 402, height: 778 } as const;

const action = (given: LadderAction, index: number): MacAction | undefined => {
	if ('tap' in given) return { tap: given.tap };
	if ('type' in given)
		return { type: { field: given.type.field, text: given.type.text, append: given.type.append === true } };
	if ('submit' in given) return { submit: given.submit };
	if ('erase' in given) return { erase: given.erase };
	if ('wait' in given) return undefined;
	throw new Error(`step ${index}: the Mac journey does not do ${Object.keys(given).join(', ')} yet`);
};

const PHONE_ONLY = ['prompt', 'system', 'embedded'] as const;

/**
 * The steps the Mac shell plays for `rung`: its phone steps (the Mac app is the iOS host), with iOS's `visibleOn`, and no titles
 * for an app that shows no navigation bar. Throws naming the first action or look it cannot play yet, never leaving one out.
 */
export function macSteps(
	rung: Pick<LadderRung, 'steps'> & Partial<Pick<LadderRung, 'pick' | 'permissions' | 'location' | 'open'>>,
	app: { readonly navigationBar?: boolean } = {},
): MacStep[] {
	if (rung.pick || rung.permissions || rung.location || rung.open === 'link')
		throw new Error('the Mac journey does not set up file picks, permissions, a location or a link launch yet');
	return rung.steps.map((step: LadderStep, index) => {
		for (const name of PHONE_ONLY)
			if (step[name] !== undefined) throw new Error(`step ${index}: the Mac journey does not check ${name} yet`);
		const checks: MacCheck[] = [
			...[...step.visible, ...(step.visibleOn?.ios ?? [])].map((text) => ({ visible: text })),
			...[...(step.absent ?? []), ...(step.offScreen ?? []), ...(step.hidden ?? [])].map((text) => ({ absent: text })),
			...(step.disabled ?? []).map((text) => ({ disabled: text })),
			...[step.order ?? [], step.placed ?? []].flatMap((texts) =>
				texts.slice(1).map((text, at) => ({ below: text, under: texts[at]! })),
			),
			...(step.clearOfWindowControls ?? []).map((text) => ({ clearOfWindowControls: text })),
			...Object.entries(step.fields ?? {}).map(([field, value]) => ({ field, value })),
			...(step.title === undefined || app.navigationBar === false ? [] : [{ visible: step.title }]),
			...(step.invalid === undefined ? [] : [{ visible: step.invalid }]),
			...(step.calls ? [{ label: DEVICE_CALLS_ID, text: callsText(step.calls) }] : []),
			...(step.camera ? [{ label: CAMERA_STATE_ID, text: `camera ${step.camera}` }] : []),
			...(step.microphone ? [{ label: MICROPHONE_STATE_ID, text: `microphone ${step.microphone}` }] : []),
			...(step.engineStarts === undefined ? [] : [{ label: ENGINE_STARTS_ID, text: engineStartsText(step.engineStarts) }]),
		];
		const played = step.do && action(step.do, index);
		const wait = step.do && 'wait' in step.do ? step.do.wait + 10_000 : 0;
		return { ...(played && { do: played }), checks, timeout: Math.max(MAC_STEP_TIMEOUT, wait) };
	});
}

/** The shell's launch arguments for a journey, and where it writes its report. */
export function macJourneyFiles(steps: readonly MacStep[], size: { readonly width: number; readonly height: number }) {
	const dir = mkdtempSync(join(tmpdir(), 'markless-mac-journey-'));
	const stepsFile = join(dir, 'steps.json');
	const report = join(dir, 'report.json');
	writeFileSync(stepsFile, JSON.stringify(steps));
	return {
		arguments: ['-markless-journey', stepsFile, '-markless-journey-report', report, '-markless-journey-size', `${size.width}x${size.height}`],
		/** Each step's outcome as the shell wrote it, up to the first that failed. */
		read: (): MacStepReport[] => {
			try {
				return JSON.parse(readFileSync(report, 'utf8')) as MacStepReport[];
			} catch {
				throw new Error('the Mac app wrote no journey report: it did not start, or quit before its first step');
			}
		},
		remove: () => rmSync(dir, { recursive: true, force: true }),
	};
}
