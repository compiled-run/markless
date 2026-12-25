const VOID_ELEMENTS = new Set(
	'area base br col embed hr img input link meta param source track wbr'.split(' '),
);
const RAW_TEXT_ELEMENTS = new Set(['script', 'style']);
const NAME = /(?:\{[^{}]*\}|[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}.:-]*)?/uy;
const WORD = /[$_\p{ID_Start}][$\u200c\u200d\p{ID_Continue}]*/uy;
const NUMBER = /\d[\w.]*/y;
const REGEX = /\/(?![*/])(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\/[a-z]*/y;
const TEMPLATE_WORD = /@[a-z]*/y;
// Words an expression, and so an element, can follow.
const BEFORE_EXPRESSION = new Set(
	'return default yield await case else do in of typeof void delete new throw extends'.split(' '),
);

type Element = {
	readonly name: string;
	/** Where its opening tag ends. */
	readonly end: number;
	readonly parent: Element | undefined;
	closed: boolean;
};

/** A run of code between brackets, with the elements open inside it. */
type Code = {
	readonly close: ')' | ']' | '}' | '`' | '';
	/** The element whose text the code stands in, or the tag it is an attribute of. */
	readonly inside: Element | undefined;
	/** Whether the last thing read ends a value, so a `<` after it compares or takes types. */
	value: boolean;
	/** `?` of conditional expressions that wait for their `:`. */
	questions: number;
	/** Between `let`, `const` or `var` and its value, where a `:` starts a type. */
	declares: boolean;
	/** In a type, where `<` starts type parameters. */
	type: boolean;
};

/**
 * The closing tag the opening tag that ends at `offset` still needs, or undefined when `offset` is not right after one,
 * or its element is void or closed already.
 */
export function closingTagAt(text: string, offset: number): string | undefined {
	if (text[offset - 1] !== '>' || text[offset - 2] === '/') return;
	const element = new Scanner(text).elementEndingAt(offset);
	if (!element || VOID_ELEMENTS.has(element.name)) return;
	// An element takes the closing tag of a parent with its name, which is then the one left open.
	for (
		let current: Element | undefined = element;
		current?.name === element.name;
		current = current.parent
	)
		if (!current.closed) return `</${element.name}>`;
	return;
}

/** Whether `offset` is in script or markup: not in a string, a comment, a tag or the body of a `<style>` or `<script>`. */
export function inCode(text: string, offset: number): boolean {
	return new Scanner(text.slice(0, offset)).endsInCode();
}

class Scanner {
	readonly #text: string;
	#at = 0;
	#code: Code = code('', undefined);
	readonly #outer: Code[] = [];
	/** The innermost open element of the code being read. */
	#element: Element | undefined;
	#found: Element | undefined;
	/** How deep in brackets the element that was found stands. */
	#depth = 0;
	/** Whether the text ended before a string, a comment, a tag or a raw body did. */
	#unfinished = false;

	constructor(text: string) {
		this.#text = text;
	}

	elementEndingAt(offset: number): Element | undefined {
		while (this.#at < this.#text.length) {
			if (this.#at >= offset && !this.#found) return;
			if (this.#element && this.#element !== this.#code.inside) this.#readChildren(offset);
			else this.#readCode(offset);
			// Nothing after the code the element stands in can close it.
			if (this.#found && this.#outer.length < this.#depth) break;
		}
		return this.#found;
	}

	endsInCode(): boolean {
		this.elementEndingAt(Infinity);
		return !this.#unfinished && this.#code.close !== '`';
	}

	#match(pattern: RegExp): string {
		pattern.lastIndex = this.#at;
		return pattern.exec(this.#text)?.[0] ?? '';
	}

	#skipPast(end: string): void {
		const found = this.#text.indexOf(end, this.#at);
		if (found < 0) this.#unfinished = true;
		this.#at = found < 0 ? this.#text.length : found + end.length;
	}

	#skipComment(): boolean {
		if (this.#text.startsWith('//', this.#at)) this.#skipPast('\n');
		else if (this.#text.startsWith('/*', this.#at)) this.#skipPast('*/');
		else return false;
		return true;
	}

	#skipString(quote: string, escapes: boolean): void {
		for (this.#at++; this.#at < this.#text.length; this.#at++) {
			const char = this.#text[this.#at];
			if (escapes && char === '\\') this.#at++;
			else if (char === quote) break;
			// An unfinished string ends with its line, so the code after it still reads as code.
			else if (escapes && char === '\n') return;
		}
		if (this.#at >= this.#text.length) this.#unfinished = true;
		this.#at++;
	}

	#open(close: Code['close'], inside: Element | undefined): void {
		this.#outer.push(this.#code);
		this.#code = code(close, inside);
		this.#element = inside;
	}

	#close(): void {
		this.#element = this.#code.inside;
		this.#code = this.#outer.pop() ?? code('', undefined);
		this.#code.value = true;
	}

	#readTemplateText(): void {
		for (; this.#at < this.#text.length; this.#at++) {
			const char = this.#text[this.#at];
			if (char === '\\') this.#at++;
			else if (char === '`') {
				this.#at++;
				return this.#close();
			} else if (char === '$' && this.#text[this.#at + 1] === '{') {
				this.#at += 2;
				return this.#open('}', this.#element);
			}
		}
	}

	#readCode(offset: number): void {
		const current = this.#code;
		if (current.close === '`') return this.#readTemplateText();
		const char = this.#text[this.#at]!;
		if (this.#skipComment()) return;
		if (/\s/.test(char)) {
			// A statement can end with its line: an element on the next one is not a comparison.
			if (char === '\n' && /^\s*<[^\s=<]/.test(this.#text.slice(this.#at, this.#at + 200)))
				current.value = current.type = false;
			this.#at++;
			return;
		}
		if (char === '"' || char === "'") {
			this.#skipString(char, true);
			current.value = true;
			return;
		}
		if (char === '`') {
			this.#at++;
			return this.#open('`', this.#element);
		}
		if (char === '(' || char === '[' || char === '{') {
			this.#at++;
			return this.#open(char === '(' ? ')' : char === '[' ? ']' : '}', this.#element);
		}
		if (char === ')' || char === ']' || char === '}') {
			this.#at++;
			// A bracket too many belongs to nothing.
			if (char === current.close) {
				this.#close();
				if (char === '}') this.#endStatementAfterBlock();
			}
			return;
		}
		const word = this.#match(WORD);
		if (word) {
			this.#at += word.length;
			current.value = !BEFORE_EXPRESSION.has(word);
			if (word === 'let' || word === 'const' || word === 'var') current.declares = true;
			if (word === 'type') current.type = true;
			return;
		}
		const number = this.#match(NUMBER);
		if (number) {
			this.#at += number.length;
			current.value = true;
			return;
		}
		if (char === '/' && !current.value) {
			const regex = this.#match(REGEX);
			if (regex) {
				this.#at += regex.length;
				current.value = true;
				return;
			}
		}
		if (char === '<' && !current.value && !current.type && this.#readTag(offset)) return;
		if (char === '<' && this.#text[this.#at + 1] !== '=' && this.#skipTypeArguments()) return;
		this.#at++;
		if (char === '?') {
			const next = this.#text[this.#at]!;
			if (next === '.' || next === '?') this.#at++;
			else if (next !== ':') current.questions++;
		} else if (char === ':') {
			if (current.questions > 0) current.questions--;
			else if (current.declares || current.close === ')') current.type = true;
		} else if (char === ';' || char === ',') current.type = current.declares = false;
		else if (char === '=') {
			// The `=` of an annotated name starts its value; the one of a type alias starts the type.
			if (current.declares) current.type = false;
			current.declares = false;
		}
		current.value = false;
	}

	#endStatementAfterBlock(): void {
		// `}` ends an object as often as a block; an element right after it can only follow a block.
		if (/^\s*<[^\s=<]/.test(this.#text.slice(this.#at, this.#at + 200)))
			this.#code.value = false;
	}

	#skipTypeArguments(): boolean {
		if (!this.#code.value) return false;
		let depth = 0;
		for (let at = this.#at; at < this.#text.length && at < this.#at + 400; at++) {
			const char = this.#text[at]!;
			if (char === '<') depth++;
			else if (char === '>' && this.#text[at - 1] !== '=') {
				if (--depth === 0) {
					this.#at = at + 1;
					return true;
				}
			} else if (char === ';' || char === ')' || char === '&') return false;
		}
		return false;
	}

	/** Reads a tag from its `<` through its `>`; false when it is none. */
	#readTag(offset: number): boolean {
		const start = this.#at++;
		const closing = this.#text[this.#at] === '/';
		if (closing) this.#at++;
		const name = this.#match(NAME);
		this.#at += name.length;
		if ((!name && this.#text[this.#at] !== '>') || this.#match(/\s*(?:,|extends\s)/y)) {
			this.#at = start;
			return false;
		}
		if (closing) {
			this.#skipPast('>');
			this.#closeElement(name);
			return true;
		}
		if (this.#text[this.#at] === '<') {
			this.#code.value = true;
			this.#skipTypeArguments();
		}
		const outer = this.#element;
		const depth = this.#outer.length;
		while (this.#at < this.#text.length) {
			const char = this.#text[this.#at]!;
			if (char === '"' || char === "'") this.#skipString(char, false);
			else if (char === '{') {
				this.#at++;
				this.#open('}', outer);
				while (this.#outer.length > depth && this.#at < this.#text.length) {
					// The typed `>` stands in an attribute's own code.
					if (this.#at >= offset && !this.#found) return true;
					if (this.#element && this.#element !== this.#code.inside)
						this.#readChildren(offset);
					else this.#readCode(offset);
				}
				this.#element = outer;
			} else if (this.#skipComment()) continue;
			else if (this.#text.startsWith('/>', this.#at)) {
				this.#at += 2;
				this.#code.value = false;
				return true;
			} else if (char === '>') {
				this.#at++;
				this.#openElement(name, offset);
				return true;
			} else if (char === '<' || char === '}') {
				// The tag was never finished.
				return true;
			} else this.#at++;
		}
		if (this.#outer.length === depth) this.#unfinished = true;
		return true;
	}

	#openElement(name: string, offset: number): void {
		const element: Element = { name, end: this.#at, parent: this.#element, closed: false };
		if (element.end === offset) {
			this.#found = element;
			this.#depth = this.#outer.length;
		}
		this.#code.value = false;
		if (VOID_ELEMENTS.has(name)) return;
		if (!RAW_TEXT_ELEMENTS.has(name)) {
			this.#element = element;
			return;
		}
		const rest = this.#text.slice(this.#at);
		const end = rest.search(new RegExp(`</${name}\\s*>`));
		if (end < 0) this.#unfinished = true;
		// A body with another opening tag of its name in it took that one's closing tag.
		if (end < 0 || new RegExp(`<${name}[\\s/>]`).test(rest.slice(0, end))) return;
		element.closed = true;
		this.#at += end;
		this.#skipPast('>');
	}

	#closeElement(name: string): void {
		for (let open = this.#element; open && open !== this.#code.inside; open = open.parent) {
			if (open.name !== name) continue;
			open.closed = true;
			this.#element = open.parent;
			break;
		}
		this.#code.value = false;
	}

	#readChildren(offset: number): void {
		const char = this.#text[this.#at];
		if (char === '<') {
			if (!this.#readTag(offset)) this.#at++;
		} else if (char === '{') {
			this.#at++;
			this.#open('}', this.#element);
		} else if (char === '}') {
			// Only the code around the elements can own it: the elements still open in it are never closed.
			this.#element = this.#code.inside;
		} else if (char === '@') {
			this.#at += this.#match(TEMPLATE_WORD).length;
			const space = this.#match(/\s*/y).length;
			if (this.#text[this.#at + space] === '(') {
				this.#at += space + 1;
				this.#open(')', this.#element);
			}
		} else if (char !== '/' || !this.#atComment() || !this.#skipComment()) this.#at++;
	}

	// `//` in text is a comment only at the start of a line or right after a tag or a block, so `https://` is text.
	#atComment(): boolean {
		return (
			this.#text[this.#at + 1] === '*' ||
			/(?:^|[\n>}])[ \t]*$/.test(this.#text.slice(Math.max(0, this.#at - 200), this.#at))
		);
	}
}

function code(close: Code['close'], inside: Element | undefined): Code {
	return { close, inside, value: false, questions: 0, declares: false, type: false };
}
