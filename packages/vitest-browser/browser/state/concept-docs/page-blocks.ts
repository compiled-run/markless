/** The code of every block on an MDX page with this language and title. */
export function blocksOf(mdx: string, language: string, title: string): string[] {
	return mdx
		.split(`\`\`\`${language} title="${title}"\n`)
		.slice(1)
		.map((rest) => rest.slice(0, rest.indexOf('```\n')));
}

/** The style.css shown with the example whose first block has this title. */
export const stylesOf = (mdx: string, title: string): string =>
	blocksOf(mdx.slice(mdx.indexOf(`\`\`\`tsui title="${title}"`)), 'css', 'style.css')[0]!;

/** Puts an example's CSS on the page and plays its animations at eight times their speed; returns what undoes both. */
export function wear(css: string): () => void {
	const sheet = document.createElement('style');
	sheet.textContent = css;
	document.head.append(sheet);
	let frame = requestAnimationFrame(function hurry() {
		for (const animation of document.getAnimations()) animation.playbackRate = 8;
		frame = requestAnimationFrame(hurry);
	});
	return () => {
		cancelAnimationFrame(frame);
		sheet.remove();
	};
}
