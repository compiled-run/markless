import { bootedBy } from '../plugins/boot.ts';

export default function booted() {
	return Response.json({ booted: bootedBy() });
}
