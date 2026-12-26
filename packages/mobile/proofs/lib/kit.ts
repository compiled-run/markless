export const SUFFIX = '!';

export function shout(word: string): string {
	return word.toUpperCase() + SUFFIX;
}

export * from './kit-more.ts';

// Never called by the rung: the phone build leaves it out, so its stream needs no engine support.
export function streamOf(word: string): ReadableStream<string> {
	return new ReadableStream({
		start(controller) {
			controller.enqueue(word);
			controller.close();
		},
	});
}
