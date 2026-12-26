let timer: ReturnType<typeof setTimeout> | undefined;

export function sendLater(form: HTMLFormElement, ms = 60) {
	clearTimeout(timer);
	timer = setTimeout(() => form.requestSubmit(), ms);
}
