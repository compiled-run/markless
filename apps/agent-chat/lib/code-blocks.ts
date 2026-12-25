// Gives the code blocks of a thread their colours and icons. Until those are loaded a block shows its plain text, as in T3 Code.
import type { MarkdownBlock } from './markdown.ts';

type Colours = typeof import('./code-colours.ts');
let colours: Colours | undefined;
let loading: Promise<void> | undefined;

interface Shown {
	readonly source: MarkdownBlock;
	readonly block: MarkdownBlock;
	readonly painter: ReturnType<Colours['createPainter']> | undefined;
}

export interface CodeReader {
	readonly read: (messageKey: string, blocks: readonly MarkdownBlock[]) => readonly MarkdownBlock[];
	readonly close: () => void;
}

/** `onLoaded` runs when blocks that were read before can now be shown in colour. */
export function codeReader(onLoaded: () => void): CodeReader {
	const shown = new Map<string, Shown>();
	const messages = new Map<string, { readonly blocks: readonly MarkdownBlock[]; readonly result: readonly MarkdownBlock[] }>();
	let isWaiting = false;
	const loaded = () => {
		if (isWaiting) return;
		isWaiting = true;
		queueMicrotask(() => {
			isWaiting = false;
			onLoaded();
		});
	};
	const readBlock = (id: string, source: MarkdownBlock): Shown => {
		const known = shown.get(id);
		if (known?.painter && known.source === source) return known;
		if (colours === undefined) {
			loading ??= import('./code-colours.ts').then((loaded) => void (colours = loaded));
			void loading.then(loaded);
			return { source, block: source, painter: undefined };
		}
		const icon = colours.codeIcon(source.language, source.title);
		if (!colours.isLoaded(source.language, loaded)) return { source, block: { ...source, ...icon }, painter: undefined };
		const isSameLanguage = known?.source.language === source.language;
		if (!isSameLanguage) known?.painter?.close();
		const painter = (isSameLanguage ? known?.painter : undefined) ?? colours.createPainter(source.language);
		return { source, block: { ...source, ...icon, codeRuns: painter.paint(source.code) }, painter };
	};
	return {
		read(messageKey, blocks) {
			if (!blocks.some((block) => block.kind === 'pre')) return blocks;
			const last = messages.get(messageKey);
			const isPainted = blocks.every((block) => block.kind !== 'pre' || shown.get(`${messageKey}/${block.key}`)?.painter);
			if (last?.blocks === blocks && isPainted) return last.result;
			const result = blocks.map((block) => {
				if (block.kind !== 'pre') return block;
				const id = `${messageKey}/${block.key}`;
				const next = readBlock(id, block);
				shown.set(id, next);
				return next.block;
			});
			messages.set(messageKey, { blocks, result });
			return result;
		},
		close() {
			for (const each of shown.values()) each.painter?.close();
			shown.clear();
			messages.clear();
		},
	};
}
