import { releaseServerLoads } from '../../../../../vitest-browser/browser/composition-grid/grid-server.ts';

export default function release(): Response {
	return Response.json(releaseServerLoads());
}
