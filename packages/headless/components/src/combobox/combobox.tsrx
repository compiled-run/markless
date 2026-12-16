import { computed, element, shared, state } from '@markless/core';
import VisuallyHidden from '../base/visually-hidden.tsrx';
import {
	clickOptionWithValue,
	isWalkableOption,
	nextHighlightValue,
	pointedOptionValue,
	scrollOptionIntoView,
} from './option-walk.ts';
import type {
	ComboboxContentProps,
	ComboboxDescriptionProps,
	ComboboxErrorProps,
	ComboboxFieldProps,
	ComboboxInputProps,
	ComboboxInstanceState,
	ComboboxItemIndicatorProps,
	ComboboxItemInstanceState,
	ComboboxItemLabelProps,
	ComboboxItemProps,
	ComboboxLabelProps,
	ComboboxRootProps,
	ComboboxTriggerProps,
} from './combobox-types.ts';

// Comparisons this family renders are held in one graph cell and read in every position: written inline in an attribute they render once and then go stale.

/** How long a press that dismissed the list keeps the trigger's own click from re-opening it, in milliseconds. */
const PRESS_GRACE = 300;

export const comboboxState = shared(
	() => {
		const combobox: ComboboxInstanceState = state({
			value: '' as string | readonly string[],
			input: '',
			highlighted: '',
			open: false,
			disabled: false,
			required: false,
			invalid: false,
			multiple: false,
			removeOnBackspace: false,
			loop: false,
			inline: false,
			name: '',
			placeholder: '',
			pointerX: -1,
			pointerY: -1,
			wasFieldEmpty: false,
			wasFieldReset: false,
			pressGraceUntil: 0,
			closed: true,
		});
		const labelEl = element<HTMLLabelElement | undefined>();
		const inputEl = element<HTMLInputElement | undefined>();
		const triggerEl = element<HTMLButtonElement | undefined>();
		const contentEl = element<HTMLDivElement | undefined>();
		const descriptionEl = element<HTMLDivElement | undefined>();
		const errorEl = element<HTMLDivElement | undefined>();
		// The array type argument is what makes this handle plural: one handle bound on every option, read back in document order.
		const optionEls = element<HTMLDivElement[]>();

		return {
			...combobox,
			labelEl,
			inputEl,
			triggerEl,
			contentEl,
			descriptionEl,
			errorEl,
			optionEls,
			// literal function type: a callback slot is only recognised from the written annotation
			onChange: undefined as ((value: string | readonly string[]) => void) | undefined,
			onInput: undefined as ((value: string) => void) | undefined,
			onOpenChange: undefined as ((open: boolean) => void) | undefined,
			/**
			 * Take or give back one option. Single mode toggles a string and writes
			 * the option's own words into the field; `multiple` toggles membership of
			 * a list and leaves the field alone, because the text there is what the
			 * person is still typing.
			 */
			choose(next: string, label: string) {
				if (combobox.disabled) return;
				const held = combobox.value;
				if (combobox.multiple) {
					const current = typeof held === 'string' ? (held === '' ? [] : [held]) : held;
					const isHeld = current.includes(next);
					const after = isHeld ? current.filter((one) => one !== next) : [...current, next];
					combobox.value = after;
					combobox.highlighted = next;
					combobox.onChange?.(after);
					return;
				}
				const isHeld = held === next;
				const after = isHeld ? '' : next;
				// Emptying a field that was holding nothing takes nothing back, and a
				// callback for a value that did not move is a change a consumer's store records.
				if (after === held) return;
				combobox.value = after;
				combobox.input = isHeld ? '' : label;
				combobox.highlighted = after;
				combobox.onChange?.(after);
			},
			setOpen(next: boolean) {
				if (combobox.disabled || combobox.open === next) return;
				combobox.open = next;
				combobox.closed = next !== true && combobox.inline !== true;
				combobox.onOpenChange?.(next);
			},
			/** The field's text changed. The consumer filters their own list from it. */
			typed(next: string) {
				combobox.input = next;
				combobox.wasFieldReset = false;
				combobox.onInput?.(next);
			},
			/** Backspace in an already empty field gives back the last chosen value. */
			removeLast() {
				const held = combobox.value;
				const current = typeof held === 'string' ? (held === '' ? [] : [held]) : held;
				if (current.length === 0) return;
				const after = current.slice(0, current.length - 1);
				combobox.value = after;
				combobox.wasFieldReset = false;
				combobox.onChange?.(after);
			},
		};
	},
	{ scope: 'subtree' },
);

/** One instance per option, rooted by `combobox.item`. */
export const comboboxItemState = shared(
	() => {
		const item: ComboboxItemInstanceState = state({ value: '', label: '', disabled: false });

		return { ...item };
	},
	{ scope: 'subtree' },
);

export function ComboboxRoot({
	value = '',
	open = false,
	disabled = false,
	required = false,
	invalid = false,
	multiple = false,
	removeOnBackspace = false,
	loop = false,
	inline = false,
	name = '',
	placeholder = '',
	onChange,
	onInput,
	onOpenChange,
	children,
	...rest
}: ComboboxRootProps) @{
	const combobox = comboboxState();
	combobox.onChange = onChange;
	combobox.onInput = onInput;
	combobox.onOpenChange = onOpenChange;
	combobox.value = value;
	combobox.open = open;
	combobox.closed = open !== true && inline !== true;
	combobox.disabled = disabled;
	combobox.required = required;
	combobox.invalid = invalid;
	combobox.multiple = multiple;
	combobox.removeOnBackspace = removeOnBackspace;
	combobox.loop = loop;
	combobox.inline = inline;
	combobox.name = name;
	combobox.placeholder = placeholder;

	<div
		{...rest}
		role="group"
		ui-open={combobox.open}
		ui-closed={combobox.open !== true}
		ui-disabled={combobox.disabled}
		ui-required={combobox.required}
		ui-inline={combobox.inline}
	>{children}</div>
}

// `for` names the input, so a click on the label lands the caret in the field without a handler here.
export function ComboboxLabel({ children, ...rest }: ComboboxLabelProps) @{
	const combobox = comboboxState();

	<label {...rest} el={combobox.labelEl} for={combobox.inputEl}>{children}</label>
}

// The only tab stop in the family: DOM focus never leaves the input, which is the whole difference between this family and select.
export function ComboboxInput({
	onInput,
	onKeydown,
	onKeyup,
	...rest
}: ComboboxInputProps) @{
	const combobox = comboboxState();

	<input
		{...rest}
		el={combobox.inputEl}
		type="text"
		role="combobox"
		autocomplete="off"
		value={combobox.input}
		placeholder={combobox.placeholder}
		disabled={combobox.disabled}
		required={combobox.required}
		aria-autocomplete="list"
		aria-labelledby={combobox.labelEl}
		aria-controls={combobox.contentEl}
		// Error before description: what is wrong is conveyed before the hint,
		// wherever the two parts sit in the page.
		aria-describedby={[combobox.errorEl, combobox.descriptionEl]}
		aria-invalid={combobox.invalid ? 'true' : 'false'}
		// An inline list is part of the page, so neither word is written; `false` removes the attribute where `undefined` writes no record at all.
		aria-expanded={combobox.inline === true ? undefined : combobox.open === true ? 'true' : 'false'}
		aria-haspopup={combobox.inline === true ? undefined : 'listbox'}
		ui-open={combobox.open}
		ui-closed={combobox.open !== true}
		onInput={(event) => {
			const next = (event.target as HTMLInputElement).value;
			const isMultiple = combobox.multiple === true;
			combobox.typed(next);
			// Emptying the field in single mode gives the choice back: the text is the selection there, where with `multiple` it is only a filter.
			if (next === '' && isMultiple !== true) combobox.choose('', '');
			if (next !== '') combobox.setOpen(true);
			onInput?.(event);
		}}
		onKeydown={(event) => {
			// One guard over event fields and a bare cell, the only shape lifted into the policy that runs before the handler loads: the arrows are always the list's, the rest only while it shows, so a closed field keeps its caret keys and Enter submits its form.
			// `!closed` rather than `open`: a resumed page stops answering a cell to this policy once a handler has written it, and a negation over nothing cancels, which is the safe side.
			if (
				event.key === 'ArrowDown' ||
				event.key === 'ArrowUp' ||
				((event.key === 'Home' ||
					event.key === 'End' ||
					event.key === 'PageDown' ||
					event.key === 'PageUp' ||
					event.key === 'Enter') &&
					!combobox.closed)
			) {
				event.preventDefault();
			}

			const key = event.key;
			const options = combobox.optionEls;
			const isInline = combobox.inline === true;
			const isShowing = isInline || combobox.open === true;
			const isMultiple = combobox.multiple === true;
			const isLooping = combobox.loop === true;
			const highlighted = combobox.highlighted;
			const isStepKey = key === 'ArrowDown' || key === 'ArrowUp';
			const isJumpKey =
				key === 'Home' || key === 'End' || key === 'PageDown' || key === 'PageUp';

			if (key === 'Backspace') {
				// The family's cell, not the field's: a lazily loaded handler runs after the native dispatch, so the element already reads empty and only the cell still holds the text from before this keystroke.
				combobox.wasFieldEmpty = combobox.input === '';
			} else if (isStepKey && isShowing !== true) {
				// Closed: the key opens the list and lands the highlight at the end it asks for.
				combobox.setOpen(true);
				const landing = nextHighlightValue(options, '', key, isLooping);
				if (landing !== undefined) combobox.highlighted = landing;
			} else if ((isStepKey || isJumpKey) && isShowing) {
				const landing = nextHighlightValue(options, highlighted, key, isLooping);
				if (landing !== undefined) combobox.highlighted = landing;
				if (landing !== undefined) scrollOptionIntoView(options, landing);
			} else if (key === 'Enter' && isShowing && highlighted !== '') {
				// Through the option's own click rule, so one place decides whether the list closes.
				clickOptionWithValue(options, highlighted);
				if (isMultiple) combobox.input = '';
				if (isMultiple) combobox.wasFieldReset = true;
			} else if (key === 'Escape' && isInline !== true) {
				// An inline list has nothing to close.
				combobox.setOpen(false);
			} else if (key === 'Tab' && isInline !== true) {
				combobox.setOpen(false);
			}
			onKeydown?.(event);
		}}
		onKeyup={(event) => {
			const key = event.key;
			const isMultiple = combobox.multiple === true;
			const isArmed = combobox.removeOnBackspace === true;
			// The two flags are why the first backspace deletes text and only the second gives a value back.
			const wasEmpty = combobox.wasFieldEmpty === true || combobox.wasFieldReset === true;
			const isEmptyNow = (event.target as HTMLInputElement).value === '';
			if (key === 'Backspace' && isMultiple && isArmed && wasEmpty && isEmptyNow) {
				combobox.removeLast();
			}
			onKeyup?.(event);
		}}
	/>
}

// Not a tab stop: only the input is one.
export function ComboboxTrigger({ children, onClick, ...rest }: ComboboxTriggerProps) @{
	const combobox = comboboxState();

	<button
		{...rest}
		el={combobox.triggerEl}
		type="button"
		tabindex={-1}
		aria-controls={combobox.contentEl}
		aria-expanded={combobox.inline === true ? undefined : combobox.open === true ? 'true' : 'false'}
		aria-label="Show options"
		disabled={combobox.disabled}
		ui-open={combobox.open}
		ui-closed={combobox.open !== true}
		onClick={(event) => {
			// Without this the trigger closes an open list on the press and re-opens it on the click; armed by identity in `onDismiss` below.
			const isOpen = combobox.open === true;
			if (combobox.pressGraceUntil <= Date.now()) combobox.inputEl?.focus();
			if (combobox.pressGraceUntil <= Date.now()) combobox.setOpen(isOpen !== true);
			onClick?.(event);
		}}
	>{children}</button>
}

// Closed hides the list, never detaches it: the input points at this element's minted id, and an enlisted element removed from the document leaves the overlay stack's marks behind.
// `overlay` is written unconditionally, which is a known deviation for `inline`.
export function ComboboxContent({
	children,
	onDismiss,
	onPointermove,
	onPointerout,
	...rest
}: ComboboxContentProps) @{
	const combobox = comboboxState();
	const isShowing = computed(() => combobox.inline === true || combobox.open === true);

	<div
		{...rest}
		el={combobox.contentEl}
		overlay
		role="listbox"
		aria-labelledby={combobox.labelEl}
		aria-multiselectable={combobox.multiple === true ? 'true' : undefined}
		hidden={isShowing !== true}
		ui-open={isShowing}
		ui-closed={isShowing !== true}
		onDismiss={(event) => {
			const isInline = combobox.inline === true;
			const pressed = event.detail.pressTarget;
			const trigger = combobox.triggerEl;
			// `contains` rather than `===`: a consumer may put an icon inside the trigger, and the press lands on that.
			const isOwnTrigger = pressed !== undefined && trigger !== undefined && trigger.contains(pressed);
			if (isInline !== true) combobox.setOpen(false);
			if (isInline !== true && isOwnTrigger) combobox.pressGraceUntil = Date.now() + PRESS_GRACE;
			// The primitive moves no focus, so Escape leaving the caret in the field is the family's to write.
			if (isInline !== true && event.detail.reason === 'escape') combobox.inputEl?.focus();
			onDismiss?.(event);
		}}
		onPointermove={(event) => {
			// On the list, not each option: a handler forwarding a consumer callback costs one loader entry per element it sits on.
			const x = event.clientX;
			const y = event.clientY;
			// A move to where the last one was is a list scrolling under a still pointer (WebKit reports it as a move), not a person pointing.
			const isPointing =
				event.pointerType !== 'touch' && (x !== combobox.pointerX || y !== combobox.pointerY);
			if (isPointing) {
				combobox.pointerX = x;
				combobox.pointerY = y;
			}
			const pointed = isPointing ? pointedOptionValue(combobox.optionEls, event.target as Node) : undefined;
			if (pointed !== undefined && combobox.highlighted !== pointed) combobox.highlighted = pointed;
			onPointermove?.(event);
		}}
		onPointerout={(event) => {
			const left = event.pointerType === 'touch' ? undefined : pointedOptionValue(combobox.optionEls, event.target as Node);
			const isOntoOption = isWalkableOption(combobox.optionEls, event.relatedTarget as Node | null);
			if (left !== undefined && combobox.highlighted === left && isOntoOption !== true) {
				combobox.highlighted = '';
			}
			onPointerout?.(event);
		}}
	>{children}</div>
}

export function ComboboxItem({
	value,
	label,
	disabled = false,
	children,
	onClick,
	onFocus,
	...rest
}: ComboboxItemProps) @{
	const combobox = comboboxState();
	const item = comboboxItemState();
	item.value = value;
	// In the body rather than a destructuring default: a default naming another parameter is unreadable from a template position (MARKLESS_STATE_DESTRUCTURE_DEFAULT_UNSUPPORTED).
	item.label = label ?? value;
	// Own prop only: a seed is built from this component's props, so the combobox's own `disabled` is added at every read site instead.
	item.disabled = disabled;
	const isChosen = computed(() => {
		const held = combobox.value;
		if (typeof held === 'string') return held === item.value;
		return held.includes(item.value);
	});
	const isHighlighted = computed(() => combobox.highlighted === item.value);
	const isLocked = computed(() => item.disabled || combobox.disabled);

	// `ui-value` is the option's name in the markup: the highlight is keyed by value and DOM focus never lands on an option, so a walked element has no other way back to the value it stands for.
	<div
		{...rest}
		el={combobox.optionEls}
		role="option"
		ui-value={item.value}
		aria-selected={isChosen ? 'true' : 'false'}
		aria-disabled={isLocked ? 'true' : 'false'}
		tabindex={-1}
		ui-selected={isChosen}
		ui-highlighted={isHighlighted}
		ui-disabled={isLocked}
		onClick={(event) => {
			// The two cells, not the `isLocked` computed: a computed() read from a handler body does not guard.
			if (item.disabled !== true && combobox.disabled !== true) {
				const held = combobox.value;
				const wasChosen = typeof held === 'string' ? held === item.value : held.includes(item.value);
				combobox.choose(item.value, item.label);
				// Choosing closes; unchoosing deliberately leaves the list up.
				if (
					wasChosen !== true &&
					combobox.multiple !== true &&
					combobox.inline !== true
				) {
					combobox.setOpen(false);
				}
			}
			onClick?.(event);
		}}
		onFocus={(event) => {
			// Keeps the caret in the field whatever focuses an option - a consumer's script, find-in-page, a click.
			combobox.inputEl?.focus();
			onFocus?.(event);
		}}
	>{children}</div>
}

export function ComboboxItemLabel({ children, ...rest }: ComboboxItemLabelProps) @{
	<span {...rest}>{children}</span>
}

export function ComboboxItemIndicator({ children, ...rest }: ComboboxItemIndicatorProps) @{
	const combobox = comboboxState();
	const item = comboboxItemState();
	const isChosen = computed(() => {
		const held = combobox.value;
		if (typeof held === 'string') return held === item.value;
		return held.includes(item.value);
	});

	<span {...rest} aria-hidden="true" ui-hidden={isChosen !== true}>{children}</span>
}

export function ComboboxDescription({ children, ...rest }: ComboboxDescriptionProps) @{
	const combobox = comboboxState();

	<div {...rest} el={combobox.descriptionEl}>{children}</div>
}

// `role="alert"` so the message is spoken when it appears.
export function ComboboxError({ children, ...rest }: ComboboxErrorProps) @{
	const combobox = comboboxState();

	<div {...rest} el={combobox.errorEl} role="alert">{children}</div>
}

// A single-option `<select>` submits the same name/value pair a rebuilt option list would; the value rides as text because the option element's attribute type does not yet take one.
// One option per chosen value - what `multiple` wants - needs a `@for` over a shared-instance read, which lowers to `ReferenceError: combobox is not defined`.
export function ComboboxField({ ...rest }: ComboboxFieldProps) @{
	const combobox = comboboxState();

	<VisuallyHidden>
		<select
			{...rest}
			aria-hidden="true"
			tabindex={-1}
			name={combobox.name}
			required={combobox.required}
			disabled={combobox.disabled}
		>
			<option>{combobox.value}</option>
		</select>
	</VisuallyHidden>
}
