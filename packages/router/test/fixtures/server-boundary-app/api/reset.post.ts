import { resetAccount } from '../server/account.ts';
import { resetAsks } from '../server/asks.ts';
import { resetBranches } from '../server/branches.ts';
import { resetPages } from '../server/pages.ts';
import { resetRows } from '../server/rows.ts';
import { resetSlowReads } from '../server/slow-reads.ts';
import { resetSlowRows } from '../server/slow-rows.ts';

// Puts every value the server modules keep back to where a new server starts.
export default function reset() {
	resetAccount();
	resetAsks();
	resetBranches();
	resetPages();
	resetRows();
	resetSlowReads();
	resetSlowRows();
	return Response.json({ reset: true });
}
