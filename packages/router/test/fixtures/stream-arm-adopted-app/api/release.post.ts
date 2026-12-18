import { releaseHeld } from '../lib/held.ts';

export default function release(): Response {
	return Response.json(releaseHeld());
}
