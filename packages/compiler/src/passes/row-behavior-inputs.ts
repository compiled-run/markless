import type { SemanticGraphArtifact } from '../artifacts.ts';

type Behavior = SemanticGraphArtifact['behaviors'][number];

/** The behaviors on elements of this repeat's own rows; a nested repeat's rows keep theirs. */
export function behaviorsOfRows(behaviors: ReadonlyArray<Behavior>, repeatId: string): Behavior[] {
	return behaviors.filter((behavior) => behavior.keyedRepeatScopeIds?.at(-1) === repeatId);
}

/** Each argument's field path in the row item, as the analyzer resolved it; null for one that reads no row. */
export function rowInputPaths(behavior: Behavior): Array<ReadonlyArray<string> | null> {
	return behavior.inputSources.map(
		(_source, inputIndex) => behavior.rowItemInputs?.find((input) => input.inputIndex === inputIndex)?.path ?? null,
	);
}
