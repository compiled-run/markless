// A playground's boot downloads wait inert in its markup. Pointing at or focusing a block starts them; on a desktop with a fast unmetered line, so does the block coming within a screen of view. Plain script: waking the framework for this cost half a second on a slow phone.
(() => {
	// Safari ignores rel=prefetch; a low-priority fetch fills the HTTP cache the worker and imports read from.
	const prefetches = document.createElement('link').relList.supports('prefetch');
	const warmed = new WeakMap();
	const warm = (block) => {
		if (warmed.has(block)) return;
		const fetching = new AbortController();
		warmed.set(block, fetching);
		const loaded = new Set(Array.from(document.querySelectorAll('link[rel="modulepreload"]'), (link) => link.href));
		for (const link of block.querySelectorAll('link[data-code-warm]')) {
			if (loaded.has(link.href)) continue;
			if (prefetches) link.rel = 'prefetch';
			else if (link.getAttribute('as') !== 'document') fetch(link.href, { priority: 'low', signal: fetching.signal }).catch(() => {});
		}
	};
	// A touch lands moments before the press that boots the block, and a swipe over it while scrolling is no intent.
	const intent = (event) => {
		if (event.pointerType === 'touch') return;
		const block = event.target.closest?.('.code-block');
		if (block) warm(block);
	};
	addEventListener('pointerover', intent, { passive: true });
	addEventListener('focusin', intent);
	// WebKit downloads a URL again for a request made while its warm fetch is still running, so a press drops the warm-up.
	addEventListener('pointerdown', (event) => warmed.get(event.target.closest?.('.code-block'))?.abort(), true);

	const line = navigator.connection;
	const roomy =
		prefetches &&
		matchMedia('(hover: hover) and (pointer: fine)').matches &&
		(!line || (line.effectiveType === '4g' && !line.saveData && line.type !== 'cellular'));
	if (!roomy) return;
	const seen = new WeakSet();
	const shown = new IntersectionObserver((entries) => {
		for (const entry of entries) {
			if (!entry.isIntersecting) continue;
			shown.unobserve(entry.target);
			warm(entry.target);
		}
	}, { rootMargin: '100% 0px' });
	const watch = () => {
		for (const block of document.querySelectorAll('.code-block')) {
			if (seen.has(block)) continue;
			seen.add(block);
			shown.observe(block);
		}
	};
	const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(watch) : watch());
	if (document.readyState === 'complete') idle();
	else addEventListener('load', idle, { once: true });
	document.addEventListener('marklessrouterrendered', idle);
})();
