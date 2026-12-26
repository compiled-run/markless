import { asset } from '../../../site-base.ts';
import { art } from '../ink-logos.art.ts';
import { INK_MARKS } from '../ink-marks.ts';
import type { RowMark } from './view.ts';

/** A row's ink mark, one letter tall in the text colour, centred on the first line of its row: a product or check mark inline, any other from the page-mark sprite. */
export default function ShowcaseMark({ mark }: { readonly mark: RowMark }) @{
	<svg class="row-mark" viewBox={'0 0 ' + art.size + ' ' + art.size} aria-hidden="true">
		@if (mark.logo) {
			<>
				<path class="tone" d={art.logos[mark.logo].tone} />
				<path class="hatch" d={art.logos[mark.logo].hatch} />
				<path class="ink" d={art.logos[mark.logo].ink} />
			</>
		} @else {
			<use href={asset(INK_MARKS) + '#' + mark.sprite} />
		}
		<style>
			.row-mark {
				display: block;
				width: 1.2em;
				height: 1.2em;
				margin-block-start: calc((1lh - 1.2em) / 2);
				overflow: visible;
			}

			.tone {
				fill: currentColor;
				fill-rule: evenodd;
				opacity: 0.25;
			}

			.hatch {
				fill: none;
				stroke: currentColor;
				stroke-width: 1.6;
				stroke-linecap: round;
				opacity: 0.8;
			}

			.ink {
				fill: currentColor;
			}
		</style>
	</svg>
}
