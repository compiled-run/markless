export default function Sets({ current }: { current: number }) @{
	<nav aria-label="Homepage sets">
		<span>Try a set</span>
		@for (const i of [1, 2, 3, 4, 5, 6]; key i) {
			<a href={'/_home-together-' + i} aria-label={'Set ' + i} aria-current={current === i ? 'page' : undefined}>{i}</a>
		}
		<style>
			nav { display: flex; gap: clamp(3px, 1vw, 12px); align-items: center; font-weight: 700; }
			a { display: grid; place-items: center; min-width: 1.8em; min-height: 1.8em; }
			a[aria-current="page"] { background: var(--yellow); color: var(--on-accent); border-radius: 45% 57% 41% 56%; text-decoration: none; }
			@media (max-width: 465px) { nav { font-size: 1rem; } }
		</style>
	</nav>
}
