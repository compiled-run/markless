import { plainCardRuns } from '../server/board.ts';

export default function runs() {
	return Response.json({ runs: plainCardRuns() });
}
