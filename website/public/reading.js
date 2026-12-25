// The article outside the part of the screen being read is dimmed; a block the reader points at or tabs into is lit again.
(() => {
	const root = document.documentElement;
	const CHROME = 'h1, .landing-hero, .pager-top, .site-navbar, .sidebar, .sparkles, .page-meta, .mascot, markless-outline, script, style';
	const heading = (block) => block?.matches('h2, h3, h4');
	const roomy = matchMedia('(hover: hover) and (min-width: 48rem)');
	let frame = 0;
	const read = () => {
		frame = 0;
		const article = document.querySelector('.site-shell .prose');
		if (!article) return;
		if (!roomy.matches) {
			for (const block of article.querySelectorAll(':scope > [data-reading]')) block.removeAttribute('data-reading');
			return;
		}
		const blocks = [...article.children].filter((block) => block.offsetHeight > 0 && !block.matches(CHROME));
		// A page that fits the screen is all in view, so nothing is dimmed.
		if (root.scrollHeight <= innerHeight + 40) {
			for (const block of blocks) block.removeAttribute('data-reading');
			return;
		}
		const atEnd = scrollY + innerHeight >= root.scrollHeight - 4;
		const top = scrollY < 30 ? 0 : innerHeight * 0.14;
		const bottom = atEnd ? innerHeight : innerHeight * 0.8;
		const lit = new Set(
			blocks.filter((block) => {
				const box = block.getBoundingClientRect();
				return box.bottom > top && box.top < bottom;
			}),
		);
		// A heading and the block under it are read together.
		for (const block of [...lit]) {
			const at = blocks.indexOf(block);
			if (heading(block) && blocks[at + 1]) lit.add(blocks[at + 1]);
			if (heading(blocks[at - 1])) lit.add(blocks[at - 1]);
		}
		for (const block of blocks) block.setAttribute('data-reading', lit.has(block) ? 'lit' : 'dim');
	};
	const ask = () => {
		frame ||= requestAnimationFrame(read);
	};
	// ?cv=1 skips off-screen blocks; drawing each once, idle and well after the page shows, keeps its real height from then on.
	const measure = () => {
		if (!root.hasAttribute('data-cv')) return;
		setTimeout(() => (window.requestIdleCallback ?? setTimeout)(() => {
			root.setAttribute('data-cv-measure', '');
			requestAnimationFrame(() => requestAnimationFrame(() => root.removeAttribute('data-cv-measure')));
		}), 600);
	};
	document.addEventListener('marklessrouterrendered', measure);
	addEventListener('load', measure, { once: true });
	addEventListener('scroll', ask, { passive: true });
	addEventListener('resize', ask);
	document.addEventListener('marklessrouterrendered', () => {
		ask();
		const hash = location.hash;
		const target = hash && document.getElementById(hash.slice(1));
		if (!target) return;
		// A playground above the anchor can grow when its example styles arrive after navigation.
		const pending = [...document.querySelectorAll('.code-block link[rel="stylesheet"]')].filter(
			(link) => !link.sheet && (link.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING),
		);
		if (!pending.length) return;
		const y = scrollY;
		const settled = (link) => new Promise((resolve) => {
			link.addEventListener('load', resolve, { once: true });
			link.addEventListener('error', resolve, { once: true });
		});
		Promise.all(pending.map(settled)).then(() => {
			if (target.isConnected && location.hash === hash && scrollY === y) target.scrollIntoView({ behavior: 'instant' });
		});
	});
	if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ask);
	else ask();
	addEventListener('load', ask, { once: true });
})();
