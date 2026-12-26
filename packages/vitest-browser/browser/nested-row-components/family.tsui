import { computed, shared, state } from '@markless/core';

export const bar = shared(() => { const kept = state({ mounted: false }); return { ...kept }; }, { scope: 'subtree' });
export const entry = shared(() => { const kept = state({ on: false }); return { ...kept }; }, { scope: 'subtree' });
const box = shared(() => { const kept = state({ picked: '' }); return { ...kept }; }, { scope: 'subtree' });

export function Box({ children }: { readonly children?: unknown }) @{
	const one = box();
	one.picked = '';
	<div>{children}<output data-picked>{one.picked}</output></div>
}

export function Entry({ value }: { readonly value: string }) @{
	const one = box();
	const self = entry();
	self.on = false;
	<button data-entry={value} aria-pressed={self.on ? 'true' : 'false'} onClick={() => { self.on = true; one.picked = value; }}>e</button>
}

export function Choice({ value, label }: { readonly value: string; readonly label: string }) @{
	const one = box();
	const self = entry();
	self.on = false;
	const isMine = computed(() => one.picked.includes(value));
	<button data-choice={value} aria-current={isMine ? 'true' : 'false'} onClick={() => { self.on = true; one.picked = value; }}>{label}</button>
}
