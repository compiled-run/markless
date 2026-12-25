import { save, wait } from '../src/served.ts';

export default async () => {
	await wait(900);
	save();
	return { ok: true };
};
