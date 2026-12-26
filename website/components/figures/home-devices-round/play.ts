export function putt(duration: number) {
	const power = Math.min(1, Math.max(0, duration / 1300));
	const outcome = power < .5 ? 'short' : power > .73 ? 'long' : 'in';
	return { outcome, distance: outcome === 'in' ? 184 : Math.round(38 + 225 * power) };
}

export function location(event: { currentTarget: unknown; clientX: number; clientY: number }) {
	const box = event.currentTarget instanceof HTMLElement ? event.currentTarget.getBoundingClientRect() : undefined;
	if (!box) return { x:0, y:0 };
	const scale = Math.min(box.width / 360, box.height / 180);
	return {x:180+(event.clientX-box.left-box.width/2)/scale,y:90+(event.clientY-box.top-box.height/2)/scale};
}
