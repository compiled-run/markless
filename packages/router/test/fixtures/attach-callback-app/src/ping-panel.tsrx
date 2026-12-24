import { PingWatch } from './ping-watch.tsrx';

export function PingPanel({ id, onPick }: { readonly id: string; readonly onPick: (id: string) => void }) @{
	<section><PingWatch id={id} onSeen={onPick} /></section>
}
