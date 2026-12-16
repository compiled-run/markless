function ledgerLine(): string {
	throw new Error('ledger render failed for account render-secret-3e91');
}

export default function Ledger() @{
	<main>
		<p>{ledgerLine()}</p>
	</main>
}
