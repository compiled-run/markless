// The floating navbar slides away while the reader scrolls down the page and comes back on the way up, as the QDS docs header does.
(() => {
	const root = document.documentElement;
	let last = scrollY;
	// The sidebar keeps the sections a reader has open across pages. It is told only when the page would otherwise lose
	// one, so a reader with nothing to keep never wakes its code.
	const sidebar = () => document.getElementById('docs-sidebar');
	const kept = () => (root.getAttribute('data-sidebar-sections') ?? '').split(' ').filter(Boolean);
	const arriving = () => {
		const closed = kept().some((token) => sidebar()?.querySelector(`.branch[data-section="${token}"][aria-expanded="false"]`));
		if (closed) sidebar().dispatchEvent(new CustomEvent('sidebararrive'));
	};
	const start = (event) => {
		const THRESHOLD = 100;
		// The bar leaves with the page: each pixel scrolled down moves it GAIN pixels up, so a fast scroll clears it fast and a slow one gently.
		const GAIN = 1.4;
		const RETURN_AFTER = 32;
		const pill = () => document.querySelector('.nav-pill');
		let shift = 0;
		let risen = 0;
		let settle = 0;
		const reach = () => {
			const bar = pill();
			return bar ? bar.offsetTop + bar.offsetHeight + 12 : 120;
		};
		const place = (next, snap) => {
			const full = reach();
			shift = Math.max(0, Math.min(full, next));
			root.toggleAttribute('data-nav-snap', snap);
			root.style.setProperty('--nav-shift', `${shift}px`);
			root.style.setProperty('--nav-gone', `${shift / full}`);
			root.toggleAttribute('data-nav-away', shift >= full);
		};
		// When scrolling stops with the bar half out, it finishes whichever way is nearer.
		const rest = () => place(scrollY <= THRESHOLD || shift < reach() / 2 ? 0 : reach(), true);
		addEventListener(
			'scroll',
			() => {
				const y = scrollY;
				const delta = y - last;
				last = y;
				clearTimeout(settle);
				settle = setTimeout(rest, 140);
				if (pill()?.hasAttribute('ui-open')) return place(0, true);
				if (y <= THRESHOLD) return place(0, true);
				if (delta > 0) {
					risen = 0;
					place(shift + Math.min(delta, y - THRESHOLD) * GAIN, false);
				} else if (delta < 0) {
					risen -= delta;
					if (risen >= RETURN_AFTER) place(shift + delta * GAIN, false);
				}
			},
			{ passive: true },
		);
		document.addEventListener('focusin', (event) => {
			if (event.target instanceof Element && event.target.closest('.nav-pill')) place(0, true);
		});
		// The page mode: "working" while the reader works in one playground, which stays undimmed; absent while they read.
		let working = null;
		// Scrolling most of the playground out of view ends the working mode.
		const inView = new IntersectionObserver(
			(entries) => {
				const entry = entries[entries.length - 1];
				const full = Math.min(entry.boundingClientRect.height, entry.rootBounds?.height ?? innerHeight);
				if (entry.target === working && entry.intersectionRect.height < full / 2) work(null);
			},
			{ threshold: Array.from({ length: 21 }, (_, i) => i / 20) },
		);
		const work = (block) => {
			if (block === working) return;
			working?.removeAttribute('data-working');
			inView.disconnect();
			working = block;
			block?.setAttribute('data-working', '');
			if (block) inView.observe(block);
			if (block) root.dataset.pageMode = 'working';
			else delete root.dataset.pageMode;
		};
		const pressed = (event) => work(event.target instanceof Element ? event.target.closest('.code-block') : null);
		// An Escape something on the page used, such as a playground closing its suggestion list, does not also end the mode.
		const escape = (event) => {
			if (event.key === 'Escape' && !event.defaultPrevented) work(null);
		};
		const frames = new WeakSet();
		// A press in a result frame stays inside the frame's document, so the frame reports it from there.
		const watchFrame = (frame) => {
			const inner = frame.contentDocument;
			if (!inner || frames.has(inner)) return;
			frames.add(inner);
			const block = () => frame.closest('.code-block');
			inner.addEventListener('pointerdown', () => work(block()), true);
			inner.addEventListener('focusin', () => work(block()), true);
			inner.addEventListener('keydown', escape, true);
		};
		document.addEventListener('pointerdown', pressed, true);
		document.addEventListener('focusin', pressed, true);
		document.addEventListener('keydown', escape);
		// The first press in a frame moves focus into it, which blurs this window with the frame as its active element.
		addEventListener('blur', () => {
			const frame = document.activeElement;
			if (!(frame instanceof HTMLIFrameElement) || !frame.closest('.code-block')) return;
			watchFrame(frame);
			work(frame.closest('.code-block'));
		});
		document.addEventListener('marklessrouterrendered', () => {
			if (working && !working.isConnected) work(null);
		});
		const leaving = () => {
			const token = sidebar()?.querySelector('.branch[aria-expanded="true"]:has([aria-current="page"])')?.getAttribute('data-section');
			if (token && !kept().includes(token)) sidebar().dispatchEvent(new CustomEvent('sidebarleave', { detail: token }));
		};
		document.addEventListener(
			'click',
			(event) => {
				const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
				if (!link || link.origin !== location.origin) return;
				if (link.pathname !== location.pathname) leaving();
				// A link in the bar or the menu closes the phone's page drawer, as one inside it does.
				if (!sidebar()?.contains(link)) sidebar()?.querySelector('.sidebar-disclosure')?.removeAttribute('open');
			},
			true,
		);
		addEventListener('popstate', leaving, true);
		document.addEventListener('marklessrouterrendered', arriving);
		// The full-screen menu belongs to the narrow layout: widening past it closes the menu, or the page would stay inert behind a menu nobody can see.
		matchMedia('(min-width: 80rem) and (min-height: 37.5rem)').addEventListener('change', (event) => {
			if (!event.matches) return;
			if (document.querySelector('.menu-backdrop:not([hidden])'))
				document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
		});
		if (event.type === 'popstate') leaving();
	};
	// An untouched page needs none of this, so it is set up at the first event. The window hears that event before the document does, so what is set up hears it too.
	const untouched = new AbortController();
	const wake = (event) => {
		untouched.abort();
		start(event);
	};
	for (const type of ['scroll', 'pointerover', 'pointerdown', 'keydown', 'focusin', 'click', 'popstate', 'blur', 'marklessrouterrendered'])
		addEventListener(type, wake, { capture: true, passive: true, signal: untouched.signal });
	const idle = () => root.getAttribute('data-sidebar-sections') && (window.requestIdleCallback ?? setTimeout)(arriving);
	if (document.readyState === 'complete') idle();
	else addEventListener('load', idle, { once: true });
})();
