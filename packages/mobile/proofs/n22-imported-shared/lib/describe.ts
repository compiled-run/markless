export function describeTaps(taps: number): string {
	return taps === 1 ? '1 tap so far' : `${String(taps)} taps so far`;
}
