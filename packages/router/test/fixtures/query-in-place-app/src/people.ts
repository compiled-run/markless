const PEOPLE = [
	{ id: 'p1', name: 'ada' },
	{ id: 'p2', name: 'grace' },
];

export function peopleNamed(name: string) {
	return PEOPLE.filter((person) => person.name.includes(name));
}

export async function findPeople(name: string) {
	return peopleNamed(name);
}
