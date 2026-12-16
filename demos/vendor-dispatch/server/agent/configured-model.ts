import { exampleHttpModel } from './example-http-model.ts';
import type { Model } from './model.ts';
import { standInModel } from './stand-in.ts';
import { dispatchTools } from './tools/dispatch-tools.ts';

export function configuredModel(): Model {
	const choice = process.env.DISPATCH_MODEL ?? 'stand-in';
	if (choice === 'stand-in') return standInModel();
	if (choice !== 'example-http') {
		throw new Error(`DISPATCH_MODEL must be stand-in or example-http, not ${choice}`);
	}
	const settings = {
		url: setting('DISPATCH_MODEL_URL'),
		modelName: setting('DISPATCH_MODEL_NAME'),
		key: setting('DISPATCH_MODEL_KEY'),
	};
	return exampleHttpModel(settings, dispatchTools);
}

function setting(name: string): string {
	const value = process.env[name];
	if (!value) throw new Error(`DISPATCH_MODEL is example-http, so set ${name}`);
	return value;
}
