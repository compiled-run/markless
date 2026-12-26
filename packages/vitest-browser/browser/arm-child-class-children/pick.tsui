import { state } from '@markless/core';

function Glyph({ cls }: { cls?: string }) @{
	<i class={cls ? 'glyph ' + cls : 'glyph'}>*</i>
}

export function Pick({ icon }: { icon?: boolean }) @{
	let n = state(0);
	<span>
		@if (icon) {
			<button data-pick onClick={() => (n = n + 1)}><Glyph cls="big" /></button>
		} @else {
			<button data-pick onClick={() => (n = n + 1)}><Glyph />text</button>
		}
	</span>
}
