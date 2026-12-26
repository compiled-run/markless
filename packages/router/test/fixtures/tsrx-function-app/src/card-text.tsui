import { shout } from './shout.ts';

const suffix = ' ready';

export function cardText(): string {
	return `card${suffix}`;
}

export const cardLabel = (name: string): string => `${shout(name)}${suffix}`;

export default function CardTitle({ name }: { readonly name: string }) @{
	<h2 data-card-title>{name}</h2>
}
