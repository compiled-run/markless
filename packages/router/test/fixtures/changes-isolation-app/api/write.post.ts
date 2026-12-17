import { write } from '../server/ledger.ts';

export default function recordWrite() {
	return Response.json(write());
}
