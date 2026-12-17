import { rename } from '../server/profile.ts';

export default function saveProfile() {
	rename('Grace');
	return new Response(null, { status: 204 });
}
