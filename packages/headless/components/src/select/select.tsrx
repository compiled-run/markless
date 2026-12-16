import { computed, element, shared, state } from '@markless/core';
import VisuallyHidden from '../base/visually-hidden.tsrx';
import { toolbarState } from '../toolbar/toolbar.tsrx';
import {
	clearPointerHighlight,
	commitFocusedOption,
	focusMatchingOption,
	focusNeighbourOption,
	focusOpeningOption,
	highlightOption,
} from './option-focus.ts';
import type {
	SelectContentProps,
	SelectFieldProps,
	SelectInstanceState,
	SelectItemIndicatorProps,
	SelectItemInstanceState,
	SelectItemLabelProps,
	SelectItemProps,
	SelectLabelProps,
	SelectRootProps,
	SelectTriggerProps,
} from './select-types.ts';


const TYPEAHEAD_WINDOW = 750;

export const selectState = shared(
	() => {
		const select: SelectInstanceState = state({
			value: '',
			open: false,
			disabled: false,
			required: false,
			name: '',
			search: '',
			searchAt: 0,
			pointerX: -1,
			pointerY: -1,
		});
		const labelEl = element<HTMLLabelElement | undefined>();
		const contentEl = element<HTMLDivElement | undefined>();
		const triggerEl = element<HTMLButtonElement | undefined>();
		const optionEls = element<HTMLDivElement[]>();
		const optionLabelEls = element<HTMLSpanElement[]>();

		return {
			...select,
			labelEl,
			contentEl,
			triggerEl,
			optionEls,
			optionLabelEls,
			// literal function type: a callback slot is only recognised from the written annotation
			onChange: undefined as ((value: string) => void) | undefined,
			onOpenChange: undefined as ((open: boolean) => void) | undefined,
			choose(next: string) {
				if (select.disabled || select.value === next) return;
				select.value = next;
				select.onChange?.(next);
			},
			setOpen(next: boolean) {
				if (select.disabled || select.open === next) return;
				select.open = next;
				select.onOpenChange?.(next);
			},
		};
	},
	{ scope: 'subtree' },
);

export const selectItemState = shared(
	() => {
		const item: SelectItemInstanceState = state({ value: '', disabled: false });

		return { ...item };
	},
	{ scope: 'subtree' },
);

export function SelectRoot({
	value = '',
	open = false,
	disabled = false,
	required = false,
	name = '',
	onChange,
	onOpenChange,
	children,
	...rest
}: SelectRootProps) @{
	const select = selectState();
	select.onChange = onChange;
	select.onOpenChange = onOpenChange;
	select.value = value;
	select.open = open;
	select.disabled = disabled;
	select.required = required;
	select.name = name;

	<div
		{...rest}
		ui-open={select.open}
		ui-closed={select.open !== true}
		ui-disabled={select.disabled}
		ui-required={select.required}
	>{children}</div>
}

export function SelectLabel({ children, ...rest }: SelectLabelProps) @{
	const select = selectState();

	<label {...rest} el={select.labelEl}>{children}</label>
}

export function SelectTrigger({ children, onClick, onKeydown, ...rest }: SelectTriggerProps) @{
	const select = selectState();
	const toolbar = toolbarState();
	const stop = computed(() => (toolbar.mounted === true ? -1 : undefined));

	<button
		{...rest}
		el={[select.triggerEl, toolbar.itemEls]}
		tabindex={stop}
		type="button"
		aria-haspopup="listbox"
		aria-expanded={select.open ? 'true' : 'false'}
		aria-controls={select.contentEl}
		aria-labelledby={select.labelEl}
		disabled={select.disabled}
		ui-open={select.open}
		ui-closed={select.open !== true}
		onClick={(event) => {
			const isOpening = select.open !== true;
			select.setOpen(isOpening);
			// A screen reader's activation is a click with a count and a mouse pointerType, so no click can be told from a keyboard one: every opening goes in.
			if (isOpening && select.disabled !== true) {
				focusOpeningOption(select.optionEls, select.optionLabelEls, '', false);
			}
			onClick?.(event);
		}}
		onKeydown={(event) => {
			// The prevented keys are written from event fields alone: this policy has to be readable before the handler symbol loads.
			if (
				event.key === 'ArrowDown' ||
				event.key === 'ArrowUp' ||
				event.key === 'Home' ||
				event.key === 'End'
			) {
				event.preventDefault();
			}

			const key = event.key;
			const isOpenAtFirstKey = key === 'ArrowDown' || key === 'Home';
			const isOpenAtLastKey = key === 'ArrowUp' || key === 'End';
			const isTypeaheadChar =
				key.length === 1 &&
				key !== ' ' &&
				event.ctrlKey !== true &&
				event.metaKey !== true;

			if (!select.disabled && (isOpenAtFirstKey || isOpenAtLastKey || isTypeaheadChar)) {
				const now = Date.now();
				const isSearchStale = now - select.searchAt > TYPEAHEAD_WINDOW;
				const search = isTypeaheadChar
					? (isSearchStale ? '' : select.search) + key.toLowerCase()
					: '';
				if (isTypeaheadChar) {
					select.search = search;
					select.searchAt = now;
				}
				select.setOpen(true);

				if (!event.altKey) {
					focusOpeningOption(select.optionEls, select.optionLabelEls, search, isOpenAtLastKey);
				}
			}
			onKeydown?.(event);
		}}
	>{children}</button>
}

export function SelectContent({
	children,
	onDismiss,
	onKeydown,
	onPointermove,
	onPointerout,
	...rest
}: SelectContentProps) @{
	const select = selectState();

	<div
		{...rest}
		el={select.contentEl}
		overlay
		role="listbox"
		tabindex={-1}
		aria-labelledby={select.labelEl}
		hidden={select.open !== true}
		ui-open={select.open}
		ui-closed={select.open !== true}
		onDismiss={(event) => {
			const pressed = event.detail.pressTarget;
			const trigger = select.triggerEl;
			const isOwnTrigger = pressed !== undefined && trigger !== undefined && trigger.contains(pressed);
			// The trigger's click owns this gesture; closing on pointerdown would toggle twice.
			if (isOwnTrigger) return;
			select.setOpen(false);
			if (event.detail.reason === 'escape') trigger?.focus();
			onDismiss?.(event);
		}}
		onKeydown={(event) => {
			if (
				event.key === 'ArrowDown' ||
				event.key === 'ArrowUp' ||
				event.key === 'Home' ||
				event.key === 'End' ||
				event.key === 'PageDown' ||
				event.key === 'PageUp' ||
				event.key === 'Enter' ||
				event.key === ' ' ||
				event.key === 'Escape'
			) {
				event.preventDefault();
			}

			const key = event.key;
			// `target`, not `currentTarget`: a lazy handler symbol runs after the native dispatch, when `currentTarget` is null.
			const here = event.target as HTMLElement;
			const isTypeaheadChar =
				key.length === 1 &&
				key !== ' ' &&
				event.ctrlKey !== true &&
				event.metaKey !== true;
			const isNavigationKey =
				key === 'ArrowDown' ||
				key === 'ArrowUp' ||
				key === 'Home' ||
				key === 'End' ||
				key === 'PageDown' ||
				key === 'PageUp';
			const isSelectionKey = key === 'Enter' || key === ' ';

			if (isTypeaheadChar) {
				const now = Date.now();
				const isSearchStale = now - select.searchAt > TYPEAHEAD_WINDOW;
				const search = (isSearchStale ? '' : select.search) + key.toLowerCase();
				select.search = search;
				select.searchAt = now;
				focusMatchingOption(select.optionEls, select.optionLabelEls, search);
			} else if (isNavigationKey) {
				focusNeighbourOption(select.optionEls, here, key);
			} else if (isSelectionKey) {
				commitFocusedOption(select.optionEls, here);
				select.triggerEl?.focus();
			} else if (key === 'Tab') {
				select.setOpen(false);
			} else if (key === 'Escape') {
				select.setOpen(false);
				select.triggerEl?.focus();
			}
			onKeydown?.(event);
		}}
		onPointermove={(event) => {
			// On the listbox, not each option: a handler forwarding a consumer callback costs one loader entry per element it sits on.
			const x = event.clientX;
			const y = event.clientY;
			// A move to where the last one was is a list scrolling under a still pointer (WebKit reports it as a move), not a person pointing.
			const isPointing =
				event.pointerType !== 'touch' && (x !== select.pointerX || y !== select.pointerY);
			if (isPointing) {
				select.pointerX = x;
				select.pointerY = y;
			}
			if (isPointing) highlightOption(select.optionEls, event.target as HTMLElement);
			onPointermove?.(event);
		}}
		onPointerout={(event) => {
			if (event.pointerType !== 'touch') {
				clearPointerHighlight(
					select.optionEls,
					select.contentEl,
					event.target as HTMLElement,
					event.relatedTarget as Node | null,
				);
			}
			onPointerout?.(event);
		}}
	>{children}</div>
}

export function SelectItem({
	value,
	disabled = false,
	children,
	onClick,
	...rest
}: SelectItemProps) @{
	const select = selectState();
	const item = selectItemState();
	item.value = value;
	item.disabled = disabled;
	const isChosen = computed(() => select.value === item.value);
	const isLocked = computed(() => item.disabled || select.disabled);

	<div
		{...rest}
		el={select.optionEls}
		role="option"
		aria-selected={isChosen ? 'true' : 'false'}
		aria-disabled={isLocked ? 'true' : 'false'}
		tabindex={-1}
		ui-selected={isChosen}
		ui-disabled={isLocked}
		onClick={(event) => {
			// The two cells, not the `isLocked` computed: a computed() read from a handler body does not guard.
			if (item.disabled !== true && select.disabled !== true) {
				select.choose(item.value);
				select.setOpen(false);
				select.triggerEl?.focus({ preventScroll: true });
			}
			onClick?.(event);
		}}
	>{children}</div>
}

export function SelectItemLabel({ children, ...rest }: SelectItemLabelProps) @{
	const select = selectState();

	<span {...rest} el={select.optionLabelEls}>{children}</span>
}

export function SelectItemIndicator({ children, ...rest }: SelectItemIndicatorProps) @{
	const select = selectState();
	const item = selectItemState();
	const isChosen = computed(() => select.value === item.value);

	<span {...rest} aria-hidden="true" ui-hidden={isChosen !== true}>{children}</span>
}

export function SelectField({ ...rest }: SelectFieldProps) @{
	const select = selectState();

	<VisuallyHidden>
		<select
			{...rest}
			aria-hidden="true"
			tabindex={-1}
			name={select.name}
			required={select.required}
			disabled={select.disabled}
		>
			<option>{select.value}</option>
		</select>
	</VisuallyHidden>
}
