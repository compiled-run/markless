import type { File } from './file.ts';
import Picture from './picture.tsrx';

export default function Files({ files }: { readonly files: readonly File[] }) @{
	<ul>
		@for (const file of files; key file.id) {
			<li>
				@if (file.isPicture) {
					<Picture file={file} />
				}
			</li>
		}
	</ul>
}
