import { marklessThen } from '../ssr-data/awaitable.ts';
import type { ResumeSymbol } from '../resume-types.ts';

/** A symbol that renders its component's @if or @try, told the path the component stands at in its own file. */
export function marklessOwnerFilePathSymbol(
	loaded: ResumeSymbol | Promise<ResumeSymbol>,
	ownerFilePath: string,
): ResumeSymbol | Promise<ResumeSymbol> {
	return marklessThen(
		loaded,
		(symbol): ResumeSymbol =>
			(context) => symbol({ ...context, ownerFilePath }),
	);
}
