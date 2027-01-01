import { markdownFileOfValue, withoutMarklessEnding } from '@markless/compiler/source-files';
import type { Plugin } from 'vite';

/** Where no plugin keeps a Markdown file's `frontmatter` and `md` apart, the module made of the file has them. */
export function markdownValuesPlugin(): Plugin {
	return {
		name: 'markless:markdown-values',
		enforce: 'pre',
		resolveId: {
			filter: { id: /\.mdx?\./ },
			async handler(source, importer) {
				const markdown = markdownFileOfValue(source);
				if (!markdown) return null;
				const file = await this.resolve(markdown, importer, { skipSelf: true });
				if (!file || file.external) return file;
				// By path, because a package may export the Markdown file alone.
				const value = `${withoutMarklessEnding(file.id)}${source.slice(markdown.length)}`;
				return (await this.resolve(value, importer, { skipSelf: true })) ?? file;
			},
		},
	};
}
