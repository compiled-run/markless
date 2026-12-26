import {
	AFTER_UPDATE_ATTRIBUTE_NAME,
	AFTER_UPDATE_EVENT_NAME,
	BEFORE_UPDATE_ATTRIBUTE_NAME,
	EXIT_ATTRIBUTE_NAME,
	EXIT_EVENT_NAME,
	isUpdateMomentEvent,
} from '@markless/web/fns/update-moment-names';
import type { LoweredStateWrite, SourceSpan, StateLoweringDiagnostic } from '../artifacts.ts';

const CODE = 'MARKLESS_UPDATE_MOMENT_WRITES_STATE' as const;

/** The prop an update moment's event was written as. */
function momentProp(eventName: string): string {
	if (eventName === AFTER_UPDATE_EVENT_NAME) return AFTER_UPDATE_ATTRIBUTE_NAME;
	if (eventName === EXIT_EVENT_NAME) return EXIT_ATTRIBUTE_NAME;
	return BEFORE_UPDATE_ATTRIBUTE_NAME;
}

/** One error per state write the analysis finds in an onBeforeUpdate, onAfterUpdate or onBeforeRemove handler. */
export function updateMomentWriteDiagnostics(
	eventName: string,
	writes: ReadonlyArray<LoweredStateWrite>,
	handlerSpan: SourceSpan | undefined,
): StateLoweringDiagnostic[] {
	if (!isUpdateMomentEvent(eventName)) return [];
	const prop = momentProp(eventName);
	return writes.map((write) => ({
		code: CODE,
		severity: 'error' as const,
		phase: 'state-lowering' as const,
		title: `${prop} cannot write state`,
		message: `The ${prop} function writes the state \`${write.source}\`. ${prop} runs while Markless changes the page, so it must not write state.`,
		why: 'A write there starts another page change from inside the one that called it, which can call the same function again without end.',
		...((write.sourceSpan ?? handlerSpan) ? { primarySpan: (write.sourceSpan ?? handlerSpan)! } : {}),
		passId: 'state-lowering' as const,
		artifactKeys: ['stateLowering', 'symbolResolver'],
		source: write.source,
		suggestions: [
			{
				message: `Change state in the event handler that caused the change, and keep ${prop} to reading and animating the element it is given.`,
			},
		],
		docsUrl: `https://markless.dev/errors/${CODE}`,
	}));
}
