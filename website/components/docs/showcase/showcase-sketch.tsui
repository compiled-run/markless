import { asset } from '../../../site-base.ts';
import { CAST_LAYERS, geometry, SHEET_OVER, SHEET_UNDER, type SketchSize, type shotPlacement } from './sketch.ts';

/** An app's screenshot printed on a tilted sheet of paper, drawn in ink at the size it is shown. */
export default function ShowcaseSketch({
	sketch,
	shot,
	placement,
	size,
	alt,
	lift,
}: {
	readonly sketch: string;
	readonly shot: string;
	readonly placement: ReturnType<typeof shotPlacement>;
	readonly size: SketchSize;
	readonly alt: string;
	/** The sheet lifts when pointed at, for a sketch that is a link. */
	readonly lift: boolean;
}) @{
	const view = geometry(size).view;

	<svg class={lift ? 'sketch lift' : 'sketch'} viewBox={'0 0 ' + view.width + ' ' + view.height} role="img" aria-label={alt}>
		<g class="cast">
			@for (const layer of CAST_LAYERS; key layer) {
				<use href={asset(sketch) + '#' + layer} class={'l-' + layer} />
			}
		</g>
		<g class="sheet">
			<use href={asset(sketch) + '#' + SHEET_UNDER} class="l-sheet-paper" />
			<image
				class="print"
				href={asset(shot)}
				x={placement.x}
				y={placement.y}
				width={placement.width}
				height={placement.height}
				transform={placement.transform}
				preserveAspectRatio="xMidYMin slice"
			/>
			@for (const layer of SHEET_OVER; key layer) {
				<use href={asset(sketch) + '#' + layer} class={'l-' + layer} />
			}
		</g>
		<style>
			.sketch {
				display: block;
				width: 100%;
				height: auto;
				overflow: visible;
				color: var(--ink);
			}

			.l-sheet-paper {
				fill: color-mix(in oklch, var(--paper) 88%, currentColor);
			}

			.l-sheet-shade {
				fill: currentColor;
				opacity: 0.06;
			}

			.l-sheet-hatch {
				stroke: currentColor;
				stroke-width: 0.55;
				stroke-linecap: round;
				opacity: 0.7;
			}

			.l-sheet-texture {
				stroke: currentColor;
				stroke-width: 0.4;
				stroke-linecap: round;
				opacity: 0.2;
			}

			.l-sheet-ink {
				fill: currentColor;
			}

			.print {
				filter: grayscale(1) sepia(0.35) contrast(0.8) brightness(1.04);
				mix-blend-mode: multiply;
				opacity: 0.85;

				html.dark & {
					filter: grayscale(1) sepia(0.3) contrast(0.75) brightness(0.85);
					mix-blend-mode: luminosity;
					opacity: 0.7;
				}
			}

			.lift .sheet,
			.lift .cast {
				transform-box: fill-box;
				transform-origin: 40% 40%;
				transition:
					transform 180ms ease,
					opacity 180ms ease;
			}

			.lift:hover .sheet {
				transform: translate(-1.5px, -4px) rotate(-0.6deg);
			}

			.lift:hover .cast {
				transform: translate(2px, 3px) scale(1.04);
				opacity: 0.8;
			}

			@media (prefers-reduced-motion: reduce) {
				.lift .sheet,
				.lift .cast {
					transition: none;
				}

				.lift:hover .sheet,
				.lift:hover .cast {
					transform: none;
				}
			}
		</style>
	</svg>
}
