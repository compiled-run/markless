import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from '../../../../packages/compiler/node_modules/yuku-css/dist/index.js';
import { findAll } from '../../../../packages/compiler/node_modules/yuku-css/dist/ast.js';
import { findCodeBlocks } from '../../../tooling/code-blocks.ts';
import { PAGES_DIR, shippedPages } from '../../../tooling/docs-pages.ts';
import { inkSheet } from './ink-palette.ts';
import { inkFile } from './ink-paths.ts';

const urls = (css: string) => findAll(parse(css).ast, (node) => node.type === 'Url').map((node) => String((node as { value?: unknown }).value));

describe('inkFile', () => {
	it('names the fixed-palette file of an ink drawing only', () => {
		expect(inkFile('/examples/ink/bag.svg', 'dark')).toBe('/examples/ink/bag.dark.svg');
		expect(inkFile('/examples/ink/bag.svg', 'light')).toBe('/examples/ink/bag.light.svg');
		expect(inkFile('/examples/ink/bag.dark.svg', 'light')).toBeUndefined();
		expect(inkFile('/examples/photo.svg', 'dark')).toBeUndefined();
		expect(inkFile('/examples/ink/bag.png', 'dark')).toBeUndefined();
	});
});

describe('inkSheet', () => {
	it('repeats only the rules that draw a drawing, scoped per palette, with every layer re-pointed', () => {
		const css = `.shop { display: grid; }
.shelf {
	height: 4rem;
	background: url(/examples/ink/shelf.svg) 0 100% / 100% 1.3rem no-repeat,
		url("/examples/ink/bag.svg") 0 0 / 2rem repeat-x;
}
@media (width > 30rem) {
	.basket { background: url('/examples/ink/basket.svg'); }
}
.photo { background: url(/examples/photo.jpg); }`;
		const sheet = inkSheet(css);
		expect(sheet).toContain("@scope (:root[data-ink='light'])");
		expect(sheet).toContain("@scope (:root[data-ink='dark'])");
		expect(sheet).toContain('.shelf {background-image: url(/examples/ink/shelf.dark.svg), url(/examples/ink/bag.dark.svg)}');
		expect(sheet).toContain('@media (width > 30rem) {\n\t.basket { background: url(/examples/ink/basket.light.svg); }');
		expect(sheet).not.toContain('.shop');
		expect(sheet).not.toContain('photo');
		expect(sheet).not.toMatch(/ink\/(shelf|bag|basket)\.svg/);
	});

	it("repeats only a rule's drawing declarations, so a later state class still overrides the rest", () => {
		const sheet = inkSheet(`.disc { width: 7rem; background: url(/examples/ink/record.svg); animation: spin 2s linear infinite paused; }
.spin { animation-play-state: running; }`);
		expect(sheet).toContain('.disc {background-image: url(/examples/ink/record.dark.svg)}');
		expect(sheet).not.toContain('animation');
		expect(sheet).not.toContain('width');
	});

	it('repeats a shorthand as its images only, so sizes a later rule gives the layers still apply', () => {
		const sheet = inkSheet(`.fist { background: url(/examples/ink/glove.svg) center / contain no-repeat; }
.fist { background-image: url(/examples/ink/glove-snap.svg), url(/examples/ink/glove.svg); background-size: 0 0, contain; }
.fade { background: linear-gradient(red, blue), url(/examples/ink/glove.svg) no-repeat, red; }`);
		expect(sheet).toContain('.fist {background-image: url(/examples/ink/glove.light.svg)}');
		expect(sheet).toContain('.fist {background-image: url(/examples/ink/glove-snap.light.svg), url(/examples/ink/glove.light.svg)}');
		expect(sheet).toContain('.fade {background-image: linear-gradient(red, blue), url(/examples/ink/glove.dark.svg), none}');
		expect(sheet).not.toContain('contain');
	});

	it('points every sample at fixed-palette files that exist', () => {
		const publicDir = join(PAGES_DIR, '../public');
		expect(urls(inkSheet('.a { background: url(/examples/ink/bag.svg); }'))).toEqual(['/examples/ink/bag.light.svg', '/examples/ink/bag.dark.svg']);
		const missing = shippedPages().flatMap((page) =>
			findCodeBlocks(readFileSync(join(PAGES_DIR, page), 'utf8'), page)
				.flatMap((block) => block.files)
				.filter((file) => file.name.endsWith('.css'))
				.flatMap((file) => urls(inkSheet(file.code)))
				.filter((drawing) => !existsSync(join(publicDir, drawing)))
				.map((drawing) => `${page}: ${drawing}`),
		);
		expect(missing).toEqual([]);
	});

	it('is empty for a sheet that draws no ink drawing', () => {
		expect(inkSheet('.a { background: url(/examples/photo.jpg); color: red; }')).toBe('');
		expect(inkSheet('')).toBe('');
	});
});
