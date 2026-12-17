let name = 'Ada';

export function profileName(): string {
	return name;
}

export function rename(next: string): void {
	name = next;
}
