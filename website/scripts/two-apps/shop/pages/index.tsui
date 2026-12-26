import { basket } from '@inkwell/basket';

const inks = ['Midnight', 'Rose', 'Moss'];

export default function Shop() @{
	<main class="shop">
		<h2>Inkwell</h2>
		<ul class="shelf">
			@for (const ink of inks; key ink) {
				<li class="ink" data-ink={ink}>
					<i class="bottle" aria-hidden="true" />
					<span>{ink}</span>
					<button
						type="button"
						onClick={() => (basket.inks = [...basket.inks, ink])}
					>
						Add
					</button>
				</li>
			}
		</ul>
		<p class="count">Basket: {basket.inks.length}</p>
		<style>
			.shop {
				display: grid;
				gap: 0.6rem;
				align-content: start;
			}

			.shop h2 {
				margin: 0;
				font-family: 'Joy Elia', 'Shantell Sans', system-ui, sans-serif;
				font-size: 1.6rem;
				line-height: 1;
			}

			.shelf {
				display: flex;
				gap: 0.9rem;
				margin: 0;
				padding: 0 0 0.4rem;
				border-bottom: 2px solid var(--ink);
				list-style: none;
			}

			.ink {
				display: grid;
				justify-items: center;
				gap: 0.3rem;
				font-size: 0.85rem;
			}

			.bottle {
				--fill: oklch(45% 0.12 260);
				position: relative;
				width: 2.4rem;
				height: 2.8rem;
				border: 2px solid var(--ink);
				border-radius: 0.5rem 0.6rem 0.45rem 0.55rem;
				background: linear-gradient(to top, var(--fill) 62%, transparent 62%);
			}

			.bottle::before {
				position: absolute;
				bottom: 100%;
				left: 30%;
				width: 40%;
				height: 0.55rem;
				border: 2px solid var(--ink);
				border-bottom: 0;
				border-radius: 0.2rem 0.2rem 0 0;
				background: var(--ink);
				content: '';
			}

			[data-ink='Rose'] .bottle {
				--fill: var(--pink);
			}

			[data-ink='Moss'] .bottle {
				--fill: var(--green-star);
			}

			.ink button {
				padding: 0.15rem 0.7rem;
				border: 2px solid var(--ink);
				border-radius: 0.5rem 0.4rem 0.55rem 0.45rem;
				background: var(--yellow);
				color: var(--on-accent);
				font: inherit;
				cursor: pointer;
			}

			.count {
				margin: 0;
				font-weight: 700;
			}
		</style>
	</main>
}
