export const turn = (index: number, direction: number, length: number) =>
	(index + direction + length) % length;

export function slide(start: number, x: number) {
	return { start, offset: Math.max(-64, Math.min(64, x - start)) };
}

export function accountAt(index: number, dy: number, height: number, count: number) {
	return Math.max(0, Math.min(count - 1, index + Math.round(dy / height)));
}

const sessions = ['Ada', 'Kit'];
export const guest = sessions.length;

export function greeting(index: number, visit = 0) {
	const locals: { name?: string } = {};
	const name = sessions[index];
	if (name) locals.name = name;
	const message = locals.name ? `Hi, ${locals.name}!` : 'Hello!';
	return {
		index,
		visit,
		locals,
		reader: locals.name ?? 'Guest',
		message,
		said: locals.name
			? `Middleware found ${locals.name} for this request and the page greets ${locals.name}.`
			: 'The guest request has no name, so the page just says hello.',
	};
}

export function comic(visit: number) {
	const locals = { member: visit % 2 === 1 };
	const said = locals.member
		? 'Middleware recognised a member, so the page shows the penguin riding a whale.'
		: 'This guest gets a preview with the last panel hidden.';
	return { visit, locals, said };
}

const runners = { 21: 'Dash', 84: 'Shelly' };

export function result(index: number, visit = 0) {
	const bib = index === 0 ? 21 : 84;
	const locals = { runner: runners[bib] };
	return {
		index,
		visit,
		bib,
		locals,
		said: `Middleware matched bib ${bib} to ${locals.runner}, so the results page shows ${locals.runner}.`,
	};
}

const greetings = { it: 'Ciao!', fr: 'Salut !', en: 'Hello!' };
const languages = ['it', 'fr', 'en'] as const;

export function postcard(index: number, visit = 0) {
	const locals = { language: languages[index] ?? 'en' };
	const message = greetings[locals.language];
	return {
		index,
		visit,
		locals,
		message,
		said: `Middleware picked ${locals.language} for this request and the postcard says ${message}`,
	};
}

export const beat = (visit: number) => (visit === 0 ? 'rest' : visit % 2 ? 'odd' : 'even');
