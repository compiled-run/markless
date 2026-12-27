import { authoredLine } from '@markless/compiler';
import type { DevEnvironment, Plugin } from 'vite';

// A line of a handler's module on a browser stack: the module's id, then its line and column.
const HANDLER_FRAME = /https?:\/\/[^\s()]*?\/@id\/__x00__(virtual:markless:symbol:[^\s()?]*)(?:\?[^\s():]*)?:(\d+):(\d+)/g;

/** Names the reader's own lines on a browser stack. Vite prints it in the terminal, and finds no map for a module that is not a file. */
function handlerFramesAsWritten(stack: string, environment: DevEnvironment): string {
	return stack.replace(HANDLER_FRAME, (frame, id: string, line: string, column: string) => {
		const map = environment.moduleGraph.getModuleById(`\0${id}`)?.transformResult?.map;
		if (!map || !('sources' in map)) return frame;
		const place = authoredLine(map.mappings, Number(line), Number(column));
		return place && map.sources[0] ? `${map.sources[0]}:${place.line}:${place.column}` : frame;
	});
}

/** Ahead of Vite's own printer, which reads the same message after this has. */
export function handlerFrames(clientEnvironment: string): Plugin {
	return {
		name: 'markless:handler-frames',
		apply: 'serve',
		enforce: 'pre',
		configureServer(server) {
			const environment = server.environments[clientEnvironment];
			environment?.hot.on('vite:forward-console', (payload) => {
				if (payload.type !== 'log' && payload.data.stack)
					payload.data.stack = handlerFramesAsWritten(payload.data.stack, environment);
			});
		},
	};
}
