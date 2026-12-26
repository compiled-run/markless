// How a press on a <Code> block's header button reaches its session; loaded with the block's handlers, not with the session.

type Pressable = { press(action: string): void };

/**
 * Runs the action of the header button `target` is in, through the block's session. `start` boots
 * the session or returns the one already running, so a press that lands before the session has
 * loaded takes effect once it has, and every press takes effect once.
 */
export function pressTool(target: unknown, start: (box: HTMLElement) => Promise<Pressable>): void {
	const button = (target as Element | null)?.closest?.<HTMLElement>('[data-code-action]');
	const box = button?.closest<HTMLElement>('.code-block');
	const action = button?.dataset.codeAction;
	if (box && action) void start(box).then((session) => session.press(action));
}
