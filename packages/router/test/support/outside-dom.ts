import type { Page } from '@playwright/test';

// What code outside Markless does to a sent page, and how the page answers afterwards. Every function
// that runs in the browser is self-contained: Playwright serializes it.

export const OUTSIDE_CHANGES = [
	'nothing',
	'node at body start',
	'node at body end',
	'node at html end',
	'attributes on html and body',
	'attribute on every element',
	'text split',
	'text wrapped',
	'text joined',
	'input wrapped',
	'node beside input',
	'node at start of every block',
	'node at end of every block',
	'node inside every list',
	'comments stripped',
	'comment added',
	'scripts removed',
	'static node removed',
	'dialog removed',
	'part removed',
	'part copied',
	'part moved',
	'button copied',
	'text host removed',
	'list row removed',
	'page wrapped',
] as const;
export type OutsideChange = (typeof OUTSIDE_CHANGES)[number];

/** Runs in the page. `seed` picks the target of a change that has one; unset, the target is fixed. */
export function applyOutsideChange(input: { change: string; seed?: number }): string[] {
	const { change } = input;
	const pick = <T>(list: ArrayLike<T>, fallback: number): T =>
		list[input.seed === undefined ? fallback : input.seed % list.length]!;
	const body = document.body;
	const mark = (tag: string) => {
		const node = document.createElement(tag);
		node.setAttribute('data-outside', '');
		node.textContent = 'outside';
		return node;
	};
	const all = (selector: string) => [...body.querySelectorAll<HTMLElement>(selector)];
	const texts = () => {
		const found: Text[] = [];
		const walker = document.createTreeWalker(body, NodeFilter.SHOW_TEXT);
		for (let next = walker.nextNode(); next; next = walker.nextNode())
			if (next.parentElement!.localName !== 'script' && next.nodeValue!.trim())
				found.push(next as Text);
		return found;
	};
	// The parts a change takes out or replaces, which it may cost.
	const lost = (element: Element | null | undefined) => {
		const names = element
			? [element.closest('[data-part]'), ...element.querySelectorAll('[data-part]')]
			: [];
		return names.flatMap((part) => part?.getAttribute('data-part') ?? []);
	};
	const parts = all('[data-part]');
	switch (change) {
		case 'node at body start':
			body.prepend(mark('div'));
			return [];
		case 'node at body end':
			body.append(mark('div'), mark('style'));
			return [];
		case 'node at html end':
			document.documentElement.append(mark('div'));
			return [];
		case 'attributes on html and body':
			document.documentElement.setAttribute('data-ext', '1');
			document.documentElement.classList.add('ext');
			body.setAttribute('data-ext', '1');
			body.classList.add('ext');
			return [];
		case 'attribute on every element':
			for (const element of all('*')) element.setAttribute('data-ext', '1');
			return [];
		case 'text split':
			for (const text of texts()) if (text.length > 1) text.splitText(1);
			return [];
		case 'text wrapped':
			for (const text of texts()) {
				const outer = document.createElement('font');
				const inner = document.createElement('font');
				outer.append(inner);
				text.replaceWith(outer);
				inner.append(text);
			}
			return [];
		case 'text joined':
			body.normalize();
			return [];
		case 'input wrapped':
			for (const input of all('input')) {
				const wrapper = document.createElement('div');
				input.replaceWith(wrapper);
				wrapper.append(input, mark('span'));
			}
			return [];
		case 'node beside input':
			for (const input of all('input')) input.after(mark('div'));
			return [];
		case 'node at start of every block':
			for (const block of all('main, nav, section, div, footer')) block.prepend(mark('span'));
			return [];
		case 'node at end of every block':
			for (const block of all('main, nav, section, div, footer')) block.append(mark('span'));
			return [];
		case 'node inside every list':
			for (const list of all('ul')) list.children[1]?.before(mark('li'));
			for (const row of all('[data-part=states] > div')) row.before(mark('div'));
			return [];
		case 'comments stripped': {
			const walker = document.createTreeWalker(document, NodeFilter.SHOW_COMMENT);
			const found: Node[] = [];
			for (let next = walker.nextNode(); next; next = walker.nextNode()) found.push(next);
			// A block without its comments has no place left: what is in it, and the part it is in, may go.
			const gone = found.flatMap((comment) => {
				const { data } = comment as Comment;
				if (!data.startsWith('markless:') || data.startsWith('markless:page')) return [];
				const names = [
					comment.parentElement?.closest('[data-part]')?.getAttribute('data-part') ?? '',
				];
				for (
					let at = comment.nextSibling;
					at && (at as Comment).data !== `/${data}`;
					at = at.nextSibling
				)
					if (at.nodeType === 1) names.push(...lost(at as Element));
				return names;
			});
			for (const comment of found) (comment as Comment).remove();
			return gone;
		}
		case 'comment added':
			body.prepend(document.createComment('outside'));
			for (const block of all('main, section'))
				block.prepend(document.createComment('outside'));
			return [];
		case 'scripts removed':
			for (const script of all('script')) script.remove();
			return [];
		case 'static node removed': {
			const note = pick(all('[data-static]'), 0);
			const gone = lost(note).slice(0, 1);
			note?.remove();
			return gone;
		}
		case 'dialog removed': {
			const dialog = body.querySelector('#dialog');
			const gone = lost(dialog);
			dialog?.remove();
			return gone;
		}
		case 'part removed': {
			const part = pick(parts, 0);
			const gone = lost(part);
			part.remove();
			return gone;
		}
		case 'part copied': {
			const part = pick(parts, 0);
			const gone = lost(part);
			part.replaceWith(part.cloneNode(true));
			return gone;
		}
		case 'part moved': {
			const part = pick(parts, 0);
			const gone = lost(part);
			const main = body.querySelector('main');
			if (main) main.append(part);
			else parts.at(-1)!.after(part);
			return gone;
		}
		case 'button copied': {
			const button = pick(all('[data-press]'), 0);
			const gone = lost(button).slice(0, 1);
			button.replaceWith(button.cloneNode(true));
			return gone;
		}
		case 'text host removed': {
			const host = pick(all('section p:not([data-static], [data-fixed]), output'), 0);
			const gone = lost(host).slice(0, 1);
			host.remove();
			return gone;
		}
		case 'list row removed': {
			const row = pick(
				all('li:not([data-outside]), [data-part=states] > div:not([data-outside])'),
				0,
			);
			const gone = lost(row);
			row?.remove();
			return gone;
		}
		case 'page wrapped': {
			const main = body.querySelector('main');
			const page = main ? [main] : [...body.childNodes].filter((node) => node.nodeName !== 'SCRIPT');
			const wrapper = document.createElement('div');
			page[0]!.before(wrapper);
			wrapper.append(...page);
			return [];
		}
	}
	return [];
}

/** Runs in the page: one round of presses, one task apart, over every part standing on it. */
export async function pressEveryPart(round: number): Promise<void> {
	const task = () => new Promise((done) => setTimeout(done, 0));
	const own = (selector: string) =>
		[...document.body.querySelectorAll<HTMLElement>('[data-part]')].flatMap((part) => {
			const found = [...part.querySelectorAll<HTMLElement>(selector)].filter(
				(element) => element.closest('[data-part]') === part,
			);
			return found.length ? [found.at(-1)!] : [];
		});
	// Chosen before the presses: a row they add may or may not be painted by the time it is picked from.
	const picks = own('[data-pick]');
	for (const button of own('[data-press]')) {
		button.click();
		await task();
	}
	for (const button of picks) {
		button.click();
		await task();
	}
	for (const field of own('[data-type]') as HTMLInputElement[]) {
		field.value = `typed ${round}`;
		field.dispatchEvent(new InputEvent('input', { bubbles: true }));
		await task();
	}
}

/** Runs in the page: each part's own text, without what the outside change put there. */
export function readParts(): Record<string, string> {
	const read: Record<string, string> = {};
	for (const part of document.body.querySelectorAll('[data-part]')) {
		const copy = part.cloneNode(true) as Element;
		for (const node of copy.querySelectorAll('[data-outside], [data-part]')) node.remove();
		const on = copy.querySelector('p[class]')?.classList.contains('on') ? ' (on)' : '';
		read[part.getAttribute('data-part')!] = copy.textContent!.replace(/\s+/g, ' ').trim() + on;
	}
	return read;
}

export const OUTSIDE_MOMENTS = [
	'while the page loads',
	'before the wake',
	'during the wake',
	'between two presses',
	'before a page change',
] as const;
export type OutsideMoment = (typeof OUTSIDE_MOMENTS)[number];

const SLOW_FILE = 60;

export type OutsideRun = {
	/** Parts whose text differs from the same presses on an unchanged page. */
	readonly wrong: ReadonlyArray<string>;
	/** Parts the change itself took out or replaced. */
	readonly touched: ReadonlyArray<string>;
	readonly rounds: ReadonlyArray<Record<string, string>>;
	readonly errors: ReadonlyArray<string>;
};

/** Opens `url`, applies the change at the moment, presses everything twice and compares with `expected`. */
export async function runOutsideChange(
	page: Page,
	url: string,
	input: {
		readonly change: OutsideChange;
		readonly moment: OutsideMoment;
		readonly seed?: number;
	},
	expected?: ReadonlyArray<Record<string, string>>,
	// `lost: true` also waits for the parts the change took out or replaced, to see whether they answer anyway.
	{ wait = 5000, lost = false }: { readonly wait?: number; readonly lost?: boolean } = {},
): Promise<OutsideRun> {
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(error.message));
	page.on('console', (message) => {
		if (message.type() === 'error' || message.text().includes('outside Markless'))
			errors.push(message.text());
	});
	let touched: string[] = [];
	// Observers run before a parsed script does, so this lands once the markup stands and before the page's own boot.
	if (input.moment === 'while the page loads')
		await page.addInitScript(
			`{const apply=${applyOutsideChange.toString()};new MutationObserver((_, own)=>{if(!document.querySelector('footer + *, main + script, nav ~ script'))return;own.disconnect();window.__touched=apply(${JSON.stringify({ change: input.change, seed: input.seed })});}).observe(document,{childList:true,subtree:true})}`,
		);
	await page.goto(url, { waitUntil: 'load' });
	const answered = () =>
		page.waitForFunction(() => !document.querySelector('[data-pending]'), null, {
			timeout: input.moment === 'while the page loads' ? 3000 : 30_000,
		});
	// A block whose comments went before its content arrived stays as it was.
	if (input.moment === 'while the page loads') await answered().catch(() => {});
	else await answered();
	if (input.moment === 'while the page loads')
		touched = await page.evaluate(
			() => (window as unknown as { __touched?: string[] }).__touched ?? ['never applied'],
		);
	const change = async () => {
		touched = await page.evaluate(applyOutsideChange, {
			change: input.change,
			seed: input.seed,
		});
	};
	const rounds: Record<string, string>[] = [];
	const round = async (at: number) => {
		const before = await page.evaluate(readParts);
		await page.evaluate(pressEveryPart, at);
		if (input.moment === 'during the wake' && at === 0) {
			await page.waitForTimeout(3 * SLOW_FILE);
			await change();
		}
		const want = expected?.[at];
		// Unchanged page: every part with something to press has answered once its text moved.
		// A lost part is named by a file fetched at the loss, so silence counts only once the wait is over.
		const named = () => errors.some((error) => error.includes('outside Markless'));
		const pending = (read: Record<string, string>) =>
			want
				? wrongParts(read, want).some((part) => lost || !named() || !touched.includes(part))
				: answering.some((part) => read[part] === before[part]);
		const answering = want
			? []
			: await page.evaluate(() =>
					[...document.querySelectorAll('[data-press], [data-type]')].map((control) =>
						control.closest('[data-part]')!.getAttribute('data-part')!,
					),
				);
		const end = Date.now() + (want ? wait : 15_000);
		let read = await page.evaluate(readParts);
		while (Date.now() < end && pending(read)) {
			await page.waitForTimeout(25);
			read = await page.evaluate(readParts);
		}
		rounds.push(read);
	};
	if (input.moment === 'before a page change') {
		await change();
		const from = page.url();
		await page.evaluate(() => document.querySelector<HTMLElement>('[data-go]')?.click());
		await page
			.waitForFunction(
				(old) => location.href !== old && document.querySelector('[data-part=toggle]'),
				from,
				{ timeout: 3000 },
			)
			.catch(() => errors.push('the page change never landed'));
		await page.waitForTimeout(150);
		// What the change took out of the leaving page is no excuse on the arriving one.
		touched = [];
	} else if (input.moment === 'before the wake') await change();
	// The files the wake asks for arrive one after another, and the change lands between two of them.
	if (input.moment === 'during the wake')
		await page.route(/\.(js|tsrx|ts)(\?|$)/, async (route) => {
			await new Promise((done) => setTimeout(done, SLOW_FILE));
			await route.continue().catch(() => {});
		});
	await round(0);
	if (input.moment === 'between two presses') await change();
	await round(1);
	const wrong = expected
		? [
				...new Set(
					rounds.flatMap((read, at) =>
						input.moment === 'between two presses' && at === 0
							? []
							: wrongParts(read, expected[at]!),
					),
				),
			]
		: [];
	return { wrong, touched, rounds, errors };
}

function wrongParts(read: Record<string, string>, want: Record<string, string>): string[] {
	return Object.keys(read).filter((part) => read[part] !== want[part]);
}
