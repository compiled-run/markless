export default function SearchBox({ asked }: { readonly asked: string }) @{
	<input type="search" name="find" aria-label="Find" value={asked} data-layout-find />
}
