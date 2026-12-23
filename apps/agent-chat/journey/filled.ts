// What every run of a journey fills in: a pairing token the running T3 Code server minted for it, and a name for the run.
import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import type { LadderRung } from '../../../packages/mobile/proofs/ladder.ts';

const run = promisify(execFile);

/** Where `t3 pair` mints a token for the running server: its --base-dir, and the HOME it runs with. */
export type T3Server = { readonly t3: string; readonly base: string; readonly home: string };

export const T3_SERVER_DEFAULTS: T3Server = {
	t3: join(process.env.HOME ?? '', 'src/t3code-v0.1.17'),
	base: '/tmp/agent-chat-t3-3773/base',
	home: '/tmp/agent-chat-t3-3773/home',
};

export async function pairingToken(server: T3Server): Promise<string> {
	const printed = (
		await run(process.execPath, ['apps/server/src/bin.ts', 'pair', '--base-dir', server.base], {
			cwd: server.t3,
			env: { HOME: server.home, PATH: `${dirname(process.execPath)}:/usr/bin:/bin` },
		})
	).stdout;
	const line = printed.split('\n').find((entry) => entry.startsWith('Token:'));
	if (line === undefined) throw new Error('t3 pair printed no token');
	return line.slice('Token:'.length).trim();
}

const fill = <T>(value: T, names: Readonly<Record<string, string>>): T =>
	typeof value === 'string'
		? (Object.entries(names).reduce<string>((text, [name, given]) => text.replaceAll(`\${${name}}`, given), value) as T)
		: Array.isArray(value)
			? (value.map((item) => fill(item, names)) as T)
			: value !== null && typeof value === 'object'
				? (Object.fromEntries(Object.entries(value).map(([key, item]) => [key, fill(item, names)])) as T)
				: value;

/**
 * The journey at `file` with `${T3_PAIRING_TOKEN}` and `${RUN}` filled in. The server keeps every message, so a message a run
 * sends carries the run's name and an earlier run's is not taken for it.
 */
export async function filledJourney(file: string, server: T3Server): Promise<LadderRung> {
	const written = JSON.parse(readFileSync(file, 'utf8')) as LadderRung;
	return fill(written, { T3_PAIRING_TOKEN: await pairingToken(server), RUN: Date.now().toString(36) });
}
