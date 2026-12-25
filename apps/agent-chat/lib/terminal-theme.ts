// The terminal's colours, from the page's own. After T3 Code's ThreadTerminalDrawer.tsx (MIT).
import type { GhosttyColor, GhosttyTheme } from '@t3tools/terminal-ghostty/core';

const LIGHT = ['#000000', '#cd3131', '#107c10', '#949800', '#0451a5', '#bc05bc', '#0598bc', '#555555', '#666666', '#cd3131', '#14ce14', '#b5ba00', '#0451a5', '#bc05bc', '#0598bc', '#a5a5a5'];
const DARK = ['#000000', '#cd3131', '#0dbc79', '#e5e510', '#2472c8', '#bc3fbc', '#11a8cd', '#e5e5e5', '#666666', '#f14c4c', '#23d18b', '#f5f543', '#3b8eea', '#d670d6', '#29b8db', '#e5e5e5'];

/** Any CSS colour as the browser paints it. */
function painted(color: string): GhosttyColor {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 1;
	const context = canvas.getContext('2d', { willReadFrequently: true })!;
	context.fillStyle = color;
	context.fillRect(0, 0, 1, 1);
	const [r = 0, g = 0, b = 0] = context.getImageData(0, 0, 1, 1).data;
	return { r, g, b };
}

export function terminalTheme(): GhosttyTheme {
	const page = getComputedStyle(document.documentElement);
	const isDark = page.colorScheme === 'dark';
	return {
		background: painted(page.getPropertyValue('--background')),
		foreground: painted(page.getPropertyValue('--foreground')),
		cursor: isDark ? { r: 180, g: 203, b: 255 } : { r: 38, g: 56, b: 78 },
		palette: (isDark ? DARK : LIGHT).map(painted),
		selectionBackground: isDark ? 'rgba(180, 203, 255, 0.25)' : 'rgba(37, 63, 99, 0.2)',
	};
}
