import type { Model } from './model.ts';
import { standInModel } from './stand-in.ts';

export function configuredModel(): Model {
	const choice = process.env.DISPATCH_MODEL ?? 'stand-in';
	if (choice === 'stand-in') return standInModel();
	throw new Error(`DISPATCH_MODEL must be stand-in, not ${choice}`);
}
