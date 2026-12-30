import { expect, it } from 'vitest';
import { hostsSprite } from './sprite.ts';

it('writes every host into one sprite file (run with -u after editing)', async () => {
	await expect(hostsSprite()).toMatchFileSnapshot('./hosts.ink.svg');
});
