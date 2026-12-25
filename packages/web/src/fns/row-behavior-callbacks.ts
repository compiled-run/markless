// attach on elements of a keyed row, for a module whose analysis found one that calls a component's prop.
import { callbackLoader } from './callback-loader.ts';
import * as rows from './row-behaviors.ts';
import type { ResumeDomElement } from '../resume-types.ts';

type Hosted = ResumeDomElement & rows.RowBehaviorsRoot;

const calling = new WeakSet<rows.RowBehaviorsHost>();

export const row: typeof rows.row = (wire, repeat, ...rest) => {
	let at = wire.elementsByHostId.get(repeat.parentHostNodeId) as Hosted | null | undefined;
	while (at && !at.__marklessRowBehaviorsHost) at = at.parentElement as Hosted | null | undefined;
	const host = at?.__marklessRowBehaviorsHost;
	if (host && !calling.has(host)) {
		const callingHost = { ...host, loadSymbol: callbackLoader(host.loadSymbol, wire as never) };
		calling.add(callingHost);
		at!.__marklessRowBehaviorsHost = callingHost;
	}
	rows.row(wire, repeat, ...rest);
};
export { sealed, startAround, sync } from './row-behaviors.ts';
