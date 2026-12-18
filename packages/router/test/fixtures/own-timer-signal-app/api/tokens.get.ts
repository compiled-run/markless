import { objectTokens } from '#clock';
import { isolateToken, moduleToken } from '../token.ts';

// What this route's copy of an app module holds, beside what the app's own object reads from its copy.
export default async function tokens() {
	return Response.json({ route: { module: moduleToken(), isolate: isolateToken() }, object: await objectTokens() });
}
