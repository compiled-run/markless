import { Upload } from './upload.tsrx';

export function Panel({ tab, notes, ticks, onUpload, onSend }: { tab: string; notes: string; ticks: number; onUpload: (tab: string) => void; onSend: () => void }) @{
	<article data-panel>
		<h3 data-ticks>{ticks}</h3>
		<p data-body>{notes}</p>
		<p data-panel-tab>{tab}</p>
		<Upload tab={tab} onUpload={onUpload} />
		<button type="button" data-send onClick={() => onSend()}>Send</button>
	</article>
}

export function FilesPanel({ tab, notes }: { tab: string; notes: string }) @{
	<article data-files-panel>
		<p data-body>{notes}</p>
		<p data-panel-tab>{tab}</p>
	</article>
}
