import { marklessThen, type Awaitable } from '../ssr-data/awaitable.ts';
import type {
	PlacedChildren,
	RenderedPart,
	SelectOptions,
	SsrDataReadContext,
	SsrDataResidue,
	SsrDataSlot,
} from '../ssr-data/renderer.ts';

type Seeds = ReadonlyMap<string, unknown>;
type Read = (residue: SsrDataResidue, context: SsrDataReadContext) => Awaitable<unknown>;

// The value goes down the one map that reaches what a component, `{children}`, a block and a row draw, on every side.
const SELECT_VALUE_KEY = 'markless:select-value';

const withSelectValue = (seeds: Seeds | undefined, value: unknown): Seeds =>
	new Map(seeds ?? []).set(SELECT_VALUE_KEY, value);

/** The seeds a child is handed, with the value of the select it is drawn in. */
export function marklessSelectSeeds(seeds: Seeds | undefined, around: Seeds | undefined): Seeds | undefined {
	return around?.has(SELECT_VALUE_KEY) ? withSelectValue(seeds, around.get(SELECT_VALUE_KEY)) : seeds;
}

/** Draws options written outside their select with the select's value at hand. */
export const marklessSelectOptions: SelectOptions = {
	render(slot, context, renderSlot, read) {
		if (slot.kind === 'attribute' && slot.optionValue)
			return marklessThen(isShown(slot.optionValue, context, read), (shown) => ({
				html: shown ? ' selected=""' : '',
				tokens: [],
			}));
		const select = 'selectValue' in slot ? slot.selectValue : undefined;
		if (!select) return drawn(slot, context, renderSlot, read);
		return marklessThen('literal' in select ? select.literal : read(select, context), (value) =>
			drawn(slot, value == null ? context : { ...context, sharedSeeds: withSelectValue(context.sharedSeeds, value) }, renderSlot, read),
		);
	},
	rowChunkId: (chunks, componentEdgeId) =>
		chunks.find(
			({ kind, slots }) =>
				kind === 'repeat-row' &&
				slots.some((slot) => slot.kind === 'child-component' && slot.drawnInPlace && slot.componentEdgeId === componentEdgeId),
		)?.id,
	children(slot, seeds, around, draw) {
		if (!slot.drawnInPlace) return draw(marklessSelectSeeds(seeds, around));
		let part: Awaitable<RenderedPart> | undefined;
		const children: PlacedChildren = {
			html: '',
			tokens: [],
			consumed: true,
			inAsyncArm: false,
			place({ sharedSeeds, enclosingBoundaryIds }) {
				if (enclosingBoundaryIds?.length) children.inAsyncArm = true;
				if (part) return marklessThen(part, ({ html }) => ({ html, tokens: [] }));
				part = marklessThen(
					draw(marklessSelectSeeds(seeds, sharedSeeds)),
					(rendered) => {
						children.html = rendered.html;
						children.tokens = rendered.tokens;
						return rendered;
					},
				);
				return part;
			},
		};
		return children;
	},
	settle(props) {
		const children = placedChildren(props?.children);
		// Where no block showed them they are drawn for their state alone, and from here on they are plain markup.
		return children && marklessThen(children.place({}), () => void (props!.children = children.html));
	},
};

function drawn(
	slot: SsrDataSlot,
	context: SsrDataReadContext,
	renderSlot: (slot: SsrDataSlot, context: SsrDataReadContext) => Awaitable<RenderedPart>,
	read: Read,
): Awaitable<RenderedPart> {
	if (slot.kind !== 'text' || !slot.raw) return renderSlot(slot, context);
	return marklessThen(
		read(slot.residue, context),
		(value) => placedChildren(value)?.place(context) ?? renderSlot(slot, context),
	);
}

const placedChildren = (value: unknown): PlacedChildren | undefined =>
	typeof (value as PlacedChildren | null | undefined)?.place === 'function' ? (value as PlacedChildren) : undefined;

function isShown(
	operands: NonNullable<Extract<SsrDataSlot, { readonly kind: 'attribute' }>['optionValue']>,
	context: SsrDataReadContext,
	read: Read,
	at = 0,
): Awaitable<boolean> {
	const operand = operands[at];
	if (!operand || !context.sharedSeeds?.has(SELECT_VALUE_KEY)) return false;
	const select = String(context.sharedSeeds.get(SELECT_VALUE_KEY));
	return marklessThen('literal' in operand ? operand.literal : read(operand, context), (value) =>
		value == null
			? isShown(operands, context, read, at + 1)
			: // Text handed on as `{children}` is markup already.
				String(value) === ('raw' in operand && operand.raw ? markup(select) : select),
	);
}

const ENTITY: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const markup = (text: string): string => text.replace(/[&<>"]/g, (character) => ENTITY[character]!);
