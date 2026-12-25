import { afterEach, describe, expect, it, vi } from 'vitest';
import { createEditor } from './editor.ts';
import type { Highlighter } from './highlight.ts';
import type { TypingEdit } from './protocol.ts';

// Just enough of a textarea for the key handling: no layout, no browser editing commands.
class FakeInput extends EventTarget {
	value = 'let a';
	selectionStart = 5;
	selectionEnd = 5;
	readOnly = true;
	scrollTop = 0;
	scrollLeft = 0;
	classList = ['input'];
	ownerDocument = { activeElement: this as unknown, execCommand: () => false };
	setSelectionRange(start: number, end: number) {
		this.selectionStart = start;
		this.selectionEnd = end;
	}
	setRangeText(text: string, start: number, end: number) {
		this.value = this.value.slice(0, start) + text + this.value.slice(end);
	}
}

const highlighter = { lines: () => [] } as unknown as Highlighter;
const realDocument = globalThis.document;

function editor(complete?: Parameters<typeof createEditor>[1]['complete']) {
	globalThis.document = new EventTarget() as unknown as Document;
	vi.stubGlobal('window', new EventTarget());
	vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
	const input = new FakeInput();
	const output = { firstElementChild: null, children: [], append() {} };
	const host = { querySelector: (selector: string) => (selector === 'textarea' ? input : output) };
	createEditor(host as unknown as HTMLElement, { file: 'a.tsrx', highlighter, onChange() {}, complete });
	return input;
}

/** Types `text` at the end as one key's insert, the way the browser reports it. */
const typeText = (input: FakeInput, text: string) => {
	input.value += text;
	input.selectionStart = input.selectionEnd = input.value.length;
	input.dispatchEvent(Object.assign(new Event('input'), { inputType: 'insertText', data: text }));
};

const press = (input: FakeInput, key: string) => {
	const event = Object.assign(new Event('keydown', { cancelable: true }), { key });
	input.dispatchEvent(event);
	return event.defaultPrevented;
};

afterEach(() => {
	globalThis.document = realDocument;
	vi.unstubAllGlobals();
});

describe('asking the worker while the reader types', () => {
	it('asks again for the newest key when the answer to an earlier one comes back empty', async () => {
		vi.stubGlobal('matchMedia', () => ({ matches: true }));
		const asked: number[] = [];
		const answers: Array<(answer: null) => void> = [];
		const input = editor((_source, caret) => {
			asked.push(caret);
			return new Promise((resolve) => answers.push(resolve));
		});
		typeText(input, '\n');
		await Promise.resolve();
		typeText(input, '<');
		await Promise.resolve();
		expect(asked).toEqual([6]);
		answers[0]!(null);
		await new Promise((resolve) => setTimeout(resolve));
		expect(asked).toEqual([6, 7]);
	});

	it('asks nothing after a deletion: no edit follows one', async () => {
		vi.stubGlobal('matchMedia', () => ({ matches: true }));
		const asked: number[] = [];
		const input = editor((_source, caret) => {
			asked.push(caret);
			return new Promise(() => {});
		});
		input.value = 'let ab';
		input.selectionStart = input.selectionEnd = 6;
		input.dispatchEvent(Object.assign(new Event('input'), { inputType: 'deleteContentBackward', data: null }));
		await new Promise((resolve) => setTimeout(resolve));
		expect(asked).toEqual([]);
	});

	it('drops an edit answered for text that changed since, and asks about the newest key', async () => {
		vi.stubGlobal('matchMedia', () => ({ matches: true }));
		const asked: number[] = [];
		const answers: Array<(answer: TypingEdit | null) => void> = [];
		const input = editor((_source, caret) => {
			asked.push(caret);
			return new Promise((resolve) => answers.push(resolve));
		});
		input.value = '<p';
		input.selectionStart = input.selectionEnd = 2;
		typeText(input, '>');
		await Promise.resolve();
		typeText(input, 'H');
		await Promise.resolve();
		answers[0]!({ want: 'edit', start: 3, end: 3, value: '</p>' });
		await new Promise((resolve) => setTimeout(resolve));
		expect(input.value).toBe('<p>H');
		expect(asked).toEqual([3, 4]);
	});
});

describe('the text the editor wrote', () => {
	/** An editor whose worker closed `<p>` after the typed `>`, the caret before the closing tag it wrote. */
	async function closedTag() {
		vi.stubGlobal('matchMedia', () => ({ matches: true }));
		const input = editor((source, caret) =>
			Promise.resolve(source.endsWith('<p>') ? { want: 'edit', start: caret, end: caret, value: '</p>' } : null),
		);
		input.value = '<p';
		input.selectionStart = input.selectionEnd = 2;
		typeText(input, '>');
		await new Promise((resolve) => setTimeout(resolve));
		expect(input.value).toBe('<p></p>');
		expect(input.selectionEnd).toBe(3);
		return input;
	}
	/** A key as the browser handles it: the editor's keydown, then the browser's own insert unless it was prevented. */
	const key = (input: FakeInput, text: string) => {
		for (const char of text) {
			if (press(input, char)) continue;
			const at = input.selectionEnd;
			input.value = input.value.slice(0, at) + char + input.value.slice(at);
			input.selectionStart = input.selectionEnd = at + 1;
			input.dispatchEvent(Object.assign(new Event('input'), { inputType: 'insertText', data: char }));
		}
	};

	it('types over its own closing tag when the reader types it, never doubling it', async () => {
		const input = await closedTag();
		key(input, 'Hi</p>');
		expect(input.value).toBe('<p>Hi</p>');
		expect(input.selectionEnd).toBe(9);
	});

	it('forgets it once the caret leaves, so the same keys then type as usual', async () => {
		const input = await closedTag();
		input.selectionStart = input.selectionEnd = 1;
		input.dispatchEvent(new Event('keyup'));
		input.selectionStart = input.selectionEnd = 3;
		key(input, '</p>');
		expect(input.value).toBe('<p></p></p>');
	});

	it('puts the caret back where the reader had it when undo or redo passes its edit', async () => {
		const input = await closedTag();
		input.value = '<p>';
		input.selectionStart = 0;
		input.selectionEnd = 3;
		input.dispatchEvent(Object.assign(new Event('input'), { inputType: 'historyUndo', data: null }));
		expect([input.selectionStart, input.selectionEnd]).toEqual([3, 3]);
		input.value = '<p></p>';
		input.selectionStart = input.selectionEnd = 7;
		input.dispatchEvent(Object.assign(new Event('input'), { inputType: 'historyRedo', data: null }));
		expect([input.selectionStart, input.selectionEnd]).toEqual([3, 3]);
	});
});

describe('loading a saved edit over the starter', () => {
	it('keeps the caret a booting click put in the starter at the same code', () => {
		const input = editor();
		input.value = 'let a = 1;\nlet b = 2;';
		input.selectionStart = input.selectionEnd = 15;
		const host = { querySelector: (selector: string) => (selector === 'textarea' ? input : { firstElementChild: null, children: [], append() {} }) };
		const loaded = createEditor(host as unknown as HTMLElement, { file: 'a.tsrx', highlighter, onChange() {} });
		loaded.load('let a = 100;\nlet b = 2;\n');
		expect(input.value).toBe('let a = 100;\nlet b = 2;');
		expect(input.selectionEnd).toBe(17);
	});
});

describe('Escape then Tab', () => {
	it('leaves the editor: the Tab is left to the browser', () => {
		const input = editor();
		press(input, 'Escape');
		expect(press(input, 'Tab')).toBe(false);
	});

	it('indents again once the reader comes back into the editor', () => {
		const input = editor();
		press(input, 'Escape');
		expect(press(input, 'Tab')).toBe(false);
		input.dispatchEvent(new Event('focus'));
		expect(press(input, 'Tab')).toBe(true);
		expect(input.value).toBe('let a\t');
	});
});

describe('highlighting', () => {
	it('highlights a file only once its text differs from the lines its pane shows', () => {
		const input = editor();
		input.value = 'let a';
		Object.assign(input, { defaultValue: 'let a' });
		const highlighted: string[] = [];
		const counting = { lines: (code: string) => (highlighted.push(code), []) } as unknown as Highlighter;
		const host = { querySelector: (selector: string) => (selector === 'textarea' ? input : { firstElementChild: null, children: [], append() {} }) };
		const shown = createEditor(host as unknown as HTMLElement, { file: 'a.tsrx', highlighter: counting, onChange() {} });
		shown.showProblems([]);
		expect(highlighted, 'the server-rendered starter lines stay').toEqual([]);
		shown.load('let ab');
		shown.showProblems([]);
		expect(highlighted, 'a changed text is highlighted once').toEqual(['let ab']);
		shown.load('let a');
		expect(highlighted, 'back to the starter, the lines still show the changed text').toEqual(['let ab', 'let a']);
	});
});
