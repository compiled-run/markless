import { describe, expect, it } from 'vitest';
import { lowerRouteAnchors } from './route-anchors.ts';

const post = { name: 'pages/blog/[slug].tsui', code: 'export default function Post({ params }: { params: { slug: string } }) @{\n\t<p>{params.slug}</p>\n}\n' };
const home = (link: string) => ({ name: 'pages/index.tsui', code: `export default function Home() @{\n\t${link}\n}\n` });

describe('lowerRouteAnchors', () => {
	it("lowers a link to one of the block's own pages to its address, keeping the file's lines", () => {
		const lowered = lowerRouteAnchors([home(`<a href="/blog/[slug]" params={{ slug: 'hello' }}>Post</a>`), post]);
		expect('files' in lowered && lowered.files[0]!.code).toBe('export default function Home() @{\n\t<a href="/blog/hello">Post</a>\n}\n');
		expect('files' in lowered && lowered.files[1]).toBe(post);
	});

	it("refuses a pattern none of the block's pages has, in the file that links to it", () => {
		expect(lowerRouteAnchors([home(`<a href="/blgo/[slug]" params={{ slug: 'x' }}>Post</a>`), post])).toEqual({
			problems: [{ file: 'pages/index.tsui', line: 0, column: 0, message: 'Typed route error: /blgo/[slug] does not match any route in pages/. Did you mean /blog/[slug]?' }],
		});
	});

	it('leaves a file that does not parse to the compiler', () => {
		const broken = home('<a href="/blog/[slug]"');
		const lowered = lowerRouteAnchors([broken, post]);
		expect('files' in lowered && lowered.files[0]).toBe(broken);
	});
});
