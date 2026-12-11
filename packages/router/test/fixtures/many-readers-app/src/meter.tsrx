export function Meter({ points }: { readonly points: number }) @{
	<progress data-meter max={10} value={points} />;
}
