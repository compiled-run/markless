import { readFlag } from '../server/flag.ts';

export default function flag() {
	return Response.json(readFlag());
}
