import { describe, expect, it } from 'vitest';
import { compact, drawing, tornStripMasks } from './snippet-ink.ts';
import { frameCodeBlocks, TORN_STRIP_ART } from './torn-strip.ts';

describe('torn-strip markup', () => {
	it('wraps each code block and keeps the code as its only readable content', () => {
		const pre = '<pre data-lang="ts" class="shiki"><code>let cart = 0;</code></pre>';
		const html = frameCodeBlocks(`<p>A count:</p>${pre}<p>and</p><pre><code class="language-text">plain</code></pre>`);
		expect(html.match(/<div class="torn-strip">/g)).toHaveLength(2);
		expect(html).toContain(`<div class="torn-strip">${TORN_STRIP_ART}${pre}</div>`);
		expect(TORN_STRIP_ART).toMatch(/^<span class="torn-art" aria-hidden="true">/);
		expect(TORN_STRIP_ART.replace(/<[^>]*>/g, '')).toBe('');
	});

	it('leaves HTML without a code block alone', () => {
		const html = '<p>Inline <code>let</code> only.</p><pre-ish></pre-ish>';
		expect(frameCodeBlocks(html)).toBe(html);
	});
});

describe('torn-strip art', () => {
	const art = drawing();

	it('tears both edges unevenly: tooth spacing and depth vary, with deeper nicks', () => {
		const ys = (d: string) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Number(m[2]));
		for (const paper of [art.torn.upper.paper, art.torn.lower.paper]) {
			const edge = ys(paper);
			const spread = Math.max(...edge) - Math.min(...edge);
			expect(spread).toBeGreaterThan(4);
		}
	});

	it('writes path data as compact relative commands that keep the shape', () => {
		expect(compact('M1 2L3.5 2.5L3 -1ZM10 10Q11 11 12 10.5Q13 13 14 14')).toBe('m1 2l2.5 .5-.5-3.5zm9 8q1 1 2 .5 1 2.5 2 3.5');
	});

	it('is frozen into mask files global.css loads, drawn in black so tokens colour it (run with -u after editing)', async () => {
		for (const [name, svg] of Object.entries(tornStripMasks(art))) {
			expect(svg).not.toMatch(/<(filter|pattern|use|image)\b|href=/);
			await expect(svg).toMatchFileSnapshot(`../../../styles/masks/torn-${name}.svg`);
		}
	});
});
