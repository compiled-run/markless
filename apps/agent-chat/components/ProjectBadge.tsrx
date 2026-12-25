import { computed } from '@markless/core';
import { projectBadge } from '../lib/project-badge.ts';

// In the order projectBadge counts them.
const COLOURS = [
	'text-gray-600', 'text-red-600', 'text-orange-600', 'text-amber-600', 'text-yellow-600', 'text-lime-600',
	'text-green-600', 'text-emerald-600', 'text-teal-600', 'text-cyan-600', 'text-sky-600', 'text-blue-600',
	'text-indigo-600', 'text-violet-600', 'text-purple-600', 'text-fuchsia-600', 'text-pink-600', 'text-rose-600',
] as const;

// T3's letters for a project without an icon.
export default function ProjectBadge({ title }: { readonly title: string }) @{
	const badge = computed(() => projectBadge(title));

	<svg viewBox="0 0 16 16" data-project-badge aria-hidden="true" class={title === '' ? 'project-badge invisible' : `project-badge ${COLOURS[badge.colour]}`}>
		<text x="8" y="10.8" text-anchor="middle" fill="currentColor" font-size="8.25" font-weight="700" textLength={badge.width} lengthAdjust="spacingAndGlyphs" text-rendering="geometricPrecision">{badge.letters}</text>
	</svg>
}
