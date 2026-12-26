import { readLedger } from '../server/fake-resource.ts';
import { resource } from '../server/resource.ts';

export default function resourceRoute() {
	return Response.json({ id: resource.id, name: resource.name, ledger: readLedger() });
}
