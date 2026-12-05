import { navigate } from '@markless/router';

export function submit(event: SubmitEvent) {
	event.preventDefault();
	const form = event.target as HTMLFormElement;
	const term = String(new FormData(form).get('search') ?? '');
	void navigate(term ? `/users?search=${encodeURIComponent(term)}` : '/users');
}
