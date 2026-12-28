import { basket } from '@inkwell/basket';

export default function Chat() @{
	<aside class="chat">
		<header>Help</header>
		@if (basket.inks.length === 0) {
			<p class="said">Hi! Your basket is empty.</p>
		} @else {
			<>
				<p class="said">
					Good pick, {basket.inks.at(-1)}! Your basket holds {basket.inks.length}
					{basket.inks.length === 1 ? ' bottle' : ' bottles'}.
				</p>
				<button type="button" onClick={() => (basket.inks = [])}>Empty my basket</button>
			</>
		}
		<style>
			.chat {
				display: grid;
				gap: 0.5rem;
				align-content: start;
				width: 12.5rem;
				padding: 0.6rem 0.7rem 0.8rem;
				border: 2px solid var(--ink);
				border-radius: 0.9rem 0.8rem 0.3rem 0.85rem;
				background: var(--raised, var(--paper));
			}

			.chat header {
				font-family: 'Joy Elia', 'Shantell Sans', system-ui, sans-serif;
				font-size: 1.15rem;
				line-height: 1;
			}

			.said {
				margin: 0;
				padding: 0.4rem 0.6rem;
				border: 2px solid var(--ink);
				border-radius: 0.8rem 0.8rem 0.8rem 0.2rem;
				background: var(--tinted, var(--paper));
				color: var(--on-accent, var(--ink));
				font-size: 0.85rem;
				line-height: 1.35;
			}

			.chat button {
				justify-self: end;
				padding: 0.15rem 0.7rem;
				border: 2px solid var(--ink);
				border-radius: 0.5rem 0.4rem 0.55rem 0.45rem;
				background: var(--pink);
				color: var(--on-accent);
				font: inherit;
				font-size: 0.85rem;
				cursor: pointer;
			}
		</style>
	</aside>
}
