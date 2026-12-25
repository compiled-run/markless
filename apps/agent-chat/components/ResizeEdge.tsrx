import { state } from '@markless/core';
import { clampWidth, type Limits, widthByKey } from '../lib/panel-width.ts';

// The left edge of a panel on the right: drag it, or move it with the arrow keys.
export default function ResizeEdge({ label, width, limits, onResize, onSettle }: { readonly label: string; readonly width: number; readonly limits: Limits; readonly onResize: (width: number) => void; readonly onSettle: (width: number) => void }) @{
	const drag = state({ isOn: false, x: 0, width: 0 });

	<div
		role="separator"
		tabindex={0}
		aria-label={label}
		aria-orientation="vertical"
		aria-valuenow={width}
		aria-valuemin={limits.min}
		aria-valuemax={limits.max}
		data-dragging={drag.isOn ? 'true' : 'false'}
		class="edge"
		onPointerDown={(event) => {
			if (event.button !== 0) return;
			event.preventDefault();
			(event.target as HTMLElement).setPointerCapture(event.pointerId);
			drag.x = event.clientX;
			drag.width = width;
			drag.isOn = true;
		}}
		onPointerMove={(event) => {
			if (drag.isOn) onResize(clampWidth(drag.width + drag.x - event.clientX, limits));
		}}
		onPointerUp={() => {
			if (!drag.isOn) return;
			drag.isOn = false;
			if (width !== drag.width) onSettle(width);
		}}
		onPointerCancel={() => {
			if (!drag.isOn) return;
			drag.isOn = false;
			onResize(drag.width);
		}}
		onKeyDown={(event) => {
			if (event.altKey || event.ctrlKey || event.metaKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight' && event.key !== 'Home' && event.key !== 'End')) return;
			event.preventDefault();
			const next = widthByKey(event.key, width, limits);
			if (next !== null) onSettle(next);
		}}
	>
		<style>
			.edge { position: absolute; inset-block: 0; inset-inline-start: 0; z-index: 30; width: 0.25rem; cursor: col-resize; touch-action: none; user-select: none; outline: none; }
			.edge::after { content: ''; position: absolute; inset-block: 0; inset-inline-start: -1px; width: 1px; pointer-events: none; transition: background-color 150ms; }
			.edge:hover::after { background: var(--border); }
			.edge:is(:focus-visible, [data-dragging='true'])::after { background: color-mix(in srgb, var(--primary) 60%, transparent); }
			@media (any-pointer: coarse) { .edge { width: 0.5rem; } }
			@media (width < 768px) { .edge { display: none; } }
		</style>
	</div>
}
