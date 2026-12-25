import NameAnatomy from '../name/name-anatomy.tsrx';

type Paper = 'house' | 'honey' | 'cinnamon' | 'kraft' | 'espresso' | 'vanilla';

export default function Order({ paper, buttonArt, ink }: { paper: Paper; buttonArt?: string; ink?: number }) @{
	<div data-order-paper={paper}>
		<NameAnatomy simple={true} torn={paper === 'house'} buttonArt={buttonArt} ink={ink ?? 6} />
		<style>
			[data-order-paper] {
				--stock: #fff7e7;
				--stock-ink: #36251c;
				--sleeve: #efdbb9;
				--eraser: #e49375;
				--tab-stock: #f7c09c;
				--tab-ink: #73331e;
				--lettering: var(--tab-ink);
				--wash-ink: #eb9d714d;
				--order-kw: #ae3827;
				--order-fn: #73458d;
				--order-str: #264766;
				--order-tag: #376338;
			}

			[data-order-paper="honey"] {
				--stock: #fffbe9;
				--sleeve: #faeab4;
				--eraser: #e9a35a;
				--tab-stock: #f9d56d;
				--tab-ink: #6a370f;
				--wash-ink: #f9d56d70;
			}

			[data-order-paper="cinnamon"] {
				--stock: #f7ceaf;
				--stock-ink: #402416;
				--sleeve: #ffeace;
				--eraser: #ca7255;
				--tab-stock: #923f28;
				--tab-ink: #ffefdb;
				--lettering: #86351f;
				--wash-ink: #c95a3a37;
				--order-kw: #912b1d;
				--order-tag: #2b4c2b;
			}

			[data-order-paper="kraft"] {
				--stock: #e1ba8f;
				--stock-ink: #312013;
				--sleeve: #d9af83;
				--eraser: #fff1d4;
				--tab-stock: #fff1d4;
				--tab-ink: #5e321d;
				--wash-ink: #fff4cf80;
				--order-kw: #87221d;
				--order-fn: #5e356a;
				--order-str: #193f53;
				--order-tag: #294528;
			}

			[data-order-paper="espresso"] {
				--stock: #432c23;
				--stock-ink: #fff2d7;
				--sleeve: #754739;
				--eraser: #f8c895;
				--tab-stock: #e6b479;
				--tab-ink: #422215;
				--wash-ink: #eda57238;
				--order-kw: #ffa784;
				--order-fn: #f5c2b5;
				--order-str: #ffd986;
				--order-tag: #c8de9a;
			}

			[data-order-paper="vanilla"] {
				--stock: #fae9ba;
				--sleeve: #5d3b26;
				--eraser: #e5b078;
				--tab-stock: #492b20;
				--tab-ink: #ffebc7;
				--lettering: #63351d;
				--wash-ink: #e6ab685b;
			}

			html.dark [data-order-paper] { --lettering: #ffce9d; }

			html.dark [data-order-paper="house"] {
				--order-code-ink: var(--ink);
				--order-kw: var(--syntax-kw);
				--order-fn: var(--syntax-fn);
				--order-str: var(--syntax-str);
				--order-tag: var(--syntax-tag);
				--tab-stock: #f6b18c;
				--tab-ink: #522619;
				--lettering: #f8c19d;
				--wash-ink: #c8543052;
				--order-shadow: #120d09;
			}
		</style>
	</div>
}
