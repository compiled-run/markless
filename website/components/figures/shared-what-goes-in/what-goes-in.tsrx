import Collapsible from '../../docs/collapsible.tsrx';

const ink = (part: string) => `/examples/ink/shared-goes-in-${part}.svg`;

const INSIDE = [
	{ art: 'state', label: 'State' },
	{ art: 'values', label: 'Plain values: Set, Map, Date' },
	{ art: 'computed', label: 'Computed values' },
	{ art: 'function', label: 'Functions' },
	{ art: 'shared', label: 'Another shared value' },
	{ art: 'element', label: 'Elements' },
	{ art: 'storage', label: 'storage(): kept after a reload' },
];

export default function WhatGoesIn() @{
	<Collapsible sprite="bulb" summary="What can go in shared()?">
		<figure class="sgi">
			<div class="sgi-box">
				<img class="sgi-crate" src={ink('box')} alt="" />
				<code class="sgi-name">{'shared()'}</code>
				<ul class="sgi-in" aria-label="Goes in">
					@for (const item of INSIDE; key item.art) {
						<li data-art={item.art}>
							<img src={ink(item.art)} alt="" />
							<span>{item.label}</span>
						</li>
					}
				</ul>
			</div>
			<div class="sgi-out">
				<p class="sgi-head">Not this</p>
				<ul aria-label="Not this">
					<li>
						<img src={ink('class')} alt="" />
						<span>
							<b>An object made with new from your own class</b>
							Use a plain object in state() instead.
						</span>
					</li>
				</ul>
			</div>

			<style>
				.sgi {
					display: flex;
					flex-wrap: wrap;
					align-items: flex-end;
					gap: 1.25rem 1.75rem;
					margin: 0.5rem 0 1rem;
					font-family: 'Shantell Sans', system-ui, sans-serif;
					line-height: 1.2;
				}
				.sgi ul {
					margin: 0;
					padding: 0;
					list-style: none;
				}
				.sgi li {
					margin: 0;
				}
				.sgi-box {
					container-type: inline-size;
					position: relative;
					flex: 1 1 19rem;
					max-width: 27rem;
				}
				.sgi-crate {
					display: block;
					width: 100%;
				}
				.sgi-name {
					position: absolute;
					top: 2.6%;
					left: 0;
					right: 0;
					text-align: center;
					font-size: 4.6cqw;
					background: none;
					padding: 0;
				}
				.sgi-in {
					position: absolute;
					top: 23%;
					left: 9%;
					width: 82%;
					height: 72%;
					display: grid;
					grid-template-columns: repeat(4, 1fr);
					grid-template-rows: repeat(2, 1fr);
					align-items: center;
					gap: 1cqw 2cqw;
				}
				.sgi-in li {
					display: grid;
					justify-items: center;
					gap: 1.2cqw;
					text-align: center;
					font-size: max(0.72rem, 3.4cqw);
				}
				.sgi-in img {
					height: max(2.25rem, 10cqw);
				}
				.sgi-out {
					flex: 1 1 12rem;
					max-width: 17rem;
					padding-bottom: 0.2rem;
				}
				.sgi-head {
					margin: 0 0 0.5rem;
					font-size: 0.85rem;
					font-weight: 700;
				}
				.sgi-out ul {
					display: grid;
					gap: 0.75rem;
				}
				.sgi-out li {
					display: grid;
					grid-template-columns: 3rem 1fr;
					align-items: center;
					gap: 0.6rem;
					font-size: 0.8rem;
				}
				.sgi-out img {
					width: 3rem;
				}
				.sgi-out b {
					display: block;
					font-size: 0.9rem;
				}
			</style>
		</figure>
	</Collapsible>
}
