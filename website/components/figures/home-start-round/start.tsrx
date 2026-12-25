import StartWithAgent from '../../docs/start-with-agent.tsrx';

type Blend = 'house' | 'honey' | 'cinnamon' | 'kraft' | 'espresso' | 'vanilla';

export default function Start({ kind, reusePrompt }: { kind: Blend; reusePrompt?: boolean }) @{
	<div data-start={kind}>
		<StartWithAgent reusePrompt={reusePrompt} />
		<style>
			[data-start="honey"] {
				--order-stock: #fff8e9;
				--order-accent: #804712;
				--order-stamp: color-mix(in srgb, var(--yellow) 68%, #eeae63);
				--order-stub: #ffe9ae;

				html.dark & {
					--order-stock: #352b1e;
					--order-ink: #fff1c9;
					--order-stub: #493823;
					--order-accent: #ffdb75;
				}
			}

			[data-start="cinnamon"] {
				--order-stock: #f9d1b6;
				--order-stamp: #883720;
				--order-ink: #402416;
				--order-mark: #fff5df;
				--order-stub: #ffead2;
				--order-accent: #7a2d19;

				html.dark & {
					--order-stock: #572e25;
					--order-stub: #3e211a;
					--order-stamp: #ffd0ac;
					--order-mark: #401c11;
					--order-ink: #ffefdc;
					--order-accent: #ffc8a0;
				}
			}

			[data-start="kraft"] {
				--order-stock: #dfb78b;
				--order-stamp: #fff3d9;
				--order-stub: #edc69c;
				--order-accent: #5b2d1b;

				html.dark & {
					--order-stock: #bc8d65;
					--order-stub: #d3a67c;
					--order-stamp: #ffe3b6;
					--order-ink: #271a12;
					--order-accent: #39190c;
				}
			}

			[data-start="espresso"] {
				--order-stock: #432c23;
				--order-ink: #fff1da;
				--order-stamp: #ebc594;
				--order-accent: #ffbd86;
				--order-stub: #33221b;

				html.dark & {
					--order-stock: #291f19;
					--order-stub: #3a291f;
					--order-stamp: #e0b07f;
				}
			}

			[data-start="vanilla"] {
				--order-stock: #fae9ba;
				--order-stamp: #442d21;
				--order-mark: #fff0c9;
				--order-stub: #f2bf90;
				--order-accent: #6f301f;

				html.dark & {
					--order-stock: #d7b98f;
					--order-stub: #da9e74;
					--order-stamp: #38251d;
					--order-accent: #542416;
				}
			}
		</style>
	</div>
}
