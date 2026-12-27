/** Marks a request the server failed to answer: the page server draws the app's error page for it. */
export const FAILED_REQUEST_SYMBOL = 'markless.router.failedRequest';

export function requestFailed(request: Request): boolean {
	return Reflect.get(request, Symbol.for(FAILED_REQUEST_SYMBOL)) === true;
}
