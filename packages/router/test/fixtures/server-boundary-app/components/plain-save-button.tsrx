export function PlainSaveButton() @{
	<button type="button" data-save onClick={() => fetch('/api/page-rows', { method: 'POST' })}>{'Add'}</button>
}
