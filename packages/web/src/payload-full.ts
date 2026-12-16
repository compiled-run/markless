import {
	decodePayloadScripts as decodePayloadScriptsClient,
	type DecodedPayloadScripts,
	type EncodedPayloadScripts,
	RuntimePayloadError,
	type RuntimePayloadDiagnostic,
	type RuntimePayloadErrorCode,
	type RuntimePayloadType,
} from '../../serializer/src/protocol-client-storage.ts';
import type {
	ResumeDispatchOptions,
	ResumeDomElement,
	ResumeDomEvent,
	ResumeRuntime,
	ResumeRuntimeInput,
} from './resume.ts';
import {
	deleteResumedPayload,
	type ResumeAlreadyResumedWarning,
	type ResumeContainerKey,
} from './payload-resume-registry.ts';
export type {
	PayloadScriptDocument,
	PayloadScriptElement,
	ResumePayloadDocumentInput,
} from './payload-document.ts';

export {
	RuntimePayloadError,
	type RuntimePayloadDiagnostic,
	type RuntimePayloadErrorCode,
	type RuntimePayloadType,
};
type DevProtocolValidationModule =
	typeof import('../../serializer/src/protocol-validation-storage.ts');
type RuntimeGraph = import('@markless/runtime').RuntimeGraph;

export type ResumePayloadScriptsInput = EncodedPayloadScripts &
	Pick<
		ResumeRuntimeInput,
		| 'loadSymbol'
		| 'createVisibilityObserver'
		| 'createRemovalObserver'
		| 'applyDomJournal'
		| 'renderBranchHtml'
		| 'renderAsyncBoundary'
		| 'renderData'
		| 'rowParts'
		| 'loadRepeatModules'
	> & {
		readonly root: ResumeDomElement;
		/**
		 * How a later event forwarded through the container's dispatch queue is
		 * dispatched on this live runtime. Defaults to the generated route handoff's
		 * options: sync policy as forwarded, unmatched events ignored.
		 */
		readonly handoffDispatchOptions?: (handoff: ResumeHandoff) => ResumeDispatchOptions;
	};

export type ResumeHandoff = {
	readonly event: ResumeDomEvent;
	readonly eventRecord?: unknown;
	readonly syncPolicyAlreadyApplied?: boolean;
	readonly propagationStopped?: boolean;
};

export type ResumePayloadScriptsResult = {
	readonly decoded: DecodedPayloadScripts;
	readonly graph: RuntimeGraph;
	readonly runtime: ResumeRuntime;
	readonly warnings?: ReadonlyArray<ResumeAlreadyResumedWarning>;
};

declare const __MARKLESS_DEV_ENABLED__: boolean;

export const decodePayloadScripts =
	typeof __MARKLESS_DEV_ENABLED__ === 'undefined' || __MARKLESS_DEV_ENABLED__
		? decodeWithDevValidation(
				(await import('../../serializer/src/protocol-validation-storage.ts'))
					.decodePayloadScripts,
			)
		: decodePayloadScriptsClient;

function decodeWithDevValidation(
	validate: DevProtocolValidationModule['decodePayloadScripts'],
): typeof decodePayloadScriptsClient {
	return (input) => {
		try {
			validate(input);
		} catch (error) {
			throw normalizeRuntimePayloadError(error);
		}
		return decodePayloadScriptsClient(input);
	};
}

function normalizeRuntimePayloadError(error: unknown): Error {
	if (
		error &&
		typeof error === 'object' &&
		'code' in error &&
		'payloadType' in error &&
		'payloadScript' in error
	) {
		return new RuntimePayloadError(error as RuntimePayloadDiagnostic);
	}
	return error instanceof Error ? error : new Error(String(error));
}

// Static edge: the demand map co-demands graph construction with payload-full
// on every tier that loads it (DISPATCH_CORE and FULL_TIER); the bundler chunk
// groups keep payload-graph-construct in its own capability chunk.
export {
	createRuntimeGraphFromResumePayload,
	createRuntimeGraphFromStatePayload,
} from './payload-graph-construct.ts';

export async function resumeFromPayloadScripts(
	input: ResumePayloadScriptsInput,
): Promise<ResumePayloadScriptsResult> {
	const life = (input.root as { readonly __mL?: object }).__mL;
	const resume = await import('./payload-resume-lazy.ts');
	return resume.resumeFromPayloadScriptsImpl(input, decodePayloadScripts, life);
}

export async function resumeFromPayloadDocument(
	input: import('./payload-document.ts').ResumePayloadDocumentInput,
): Promise<ResumePayloadScriptsResult> {
	const documentPayload = await import('./payload-document.ts');
	return documentPayload.resumeFromPayloadDocument(input);
}

export function disposeResumedPayload(root: ResumeContainerKey): void {
	const resumed = deleteResumedPayload(root);
	resumed?.runtime.dispose();
	delete (root as ResumeContainerKey & { __asyncResumeRuntimeStarted?: boolean })
		.__asyncResumeRuntimeStarted;
	delete (root as ResumeContainerKey & { __marklessEventOnlyGraph?: unknown })
		.__marklessEventOnlyGraph;
}
