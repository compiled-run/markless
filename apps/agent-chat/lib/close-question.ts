let asks = true;

/** Whether a terminal is closed only after a question; read by the terminals, which live outside page state. */
export function asksBeforeClosing(): boolean {
	return asks;
}

export function askBeforeClosing(isAsked: boolean): void {
	asks = isAsked;
}
