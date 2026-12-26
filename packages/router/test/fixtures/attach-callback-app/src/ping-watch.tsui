type Told = (id: string) => void;

export function PingWatch({ id, onSeen }: { readonly id: string; readonly onSeen: Told }) @{
	<i
		data-ping={id}
		attach={(el) => {
			const tell = () => onSeen(id);
			el.addEventListener('ping', tell);
			return () => el.removeEventListener('ping', tell);
		}}
	>
		{id}
	</i>
}

export function PingListen({ onPing }: { readonly onPing: (event: Event) => void }) @{
	<i data-ping="listen" attach={(el) => { el.addEventListener('ping', onPing); }}>listen</i>
}

export function Shown({ onShown }: { readonly onShown: Told }) @{
	<i onVisible={() => onShown('shown')}>shown</i>
}
