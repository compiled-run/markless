export default function CouldNotLoad({ onRetry }: { readonly onRetry: () => void }) @{
	<button type="button" onClick={() => onRetry()}>Try again</button>
}
