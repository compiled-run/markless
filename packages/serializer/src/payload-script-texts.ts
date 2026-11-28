import type { PayloadListEncoder, RenderPayloadScriptsInput } from './payload-scripts.ts';
import type { RuntimePayloadType } from './protocol-client.ts';

/** Each payload script's type and the text it holds, as `renderPayloadScripts` writes them. */
export function payloadScriptTexts(
	input: RenderPayloadScriptsInput,
	encodeLists?: PayloadListEncoder,
): ReadonlyArray<readonly [type: RuntimePayloadType, text: string]> {
	return (['markless/state', 'markless/view'] as const).map((type) => {
		const payload = type === 'markless/state' ? input.state : input.view;
		return [type, JSON.stringify(encodeLists ? encodeLists(type, payload) : payload)];
	});
}

/** The comments a branch's arm sits between in served html. */
export function protocolBranchAnchorComments(
	branchId: string,
): readonly [start: string, end: string] {
	return [`markless:branch:${branchId}`, `/markless:branch:${branchId}`];
}

/** A computed's value as data over the one value it reads, which only a server render carries; see the compiler's SemanticStorageLookup. */
export type ProtocolStorageLookup =
	| {
			readonly kind: 'value';
			readonly subject: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
			readonly format?: { readonly before: string; readonly after: string; readonly empty: string };
	  }
	| {
			readonly kind: 'lookup';
			readonly subject: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
			readonly cases: ReadonlyArray<readonly [string, unknown]>;
			readonly otherwise: unknown;
	  }
	| {
			readonly kind: 'refused';
			readonly subject: { readonly graphNodeId: string; readonly path: ReadonlyArray<string> };
			readonly reason: 'reshapes' | 'other-reads' | 'call';
			readonly source: string;
			readonly at: string;
	  };
