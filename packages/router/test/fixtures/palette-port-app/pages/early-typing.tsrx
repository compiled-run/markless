// Each field's handler logs what it read; a test types while the page's code is still on its way.
import { element, state } from '@markless/core';
import EarlyField from '../lib/early-field.tsrx';

export default function EarlyTyping() @{
	let log = state('');
	let done = state(false);
	let query = state('first');
	let upper = state('');
	let saved = state('');
	let draft = state('old');
	let started = state(0);
	const command = element<HTMLInputElement>();
	<main>
		<input id="target" onInput={(event) => {
			const field = event.target as HTMLInputElement;
			log = `${log} ${field.value}`;
		}} />
		<textarea id="area" onInput={(event) => {
			const { currentTarget: { value } } = event;
			log = `${log} ${value}`;
		}} />
		<input id="check" type="checkbox" onChange={(event) => { log = `${log} ${event.currentTarget.checked}`; }} />
		<input id="bound-check" type="checkbox" checked={done} onChange={(event) => {
			done = event.currentTarget.checked;
			log = `${log} ${event.currentTarget.checked}`;
		}} />
		<select id="choice" onChange={(event) => { log = `${log} ${event.currentTarget.value}`; }}>
			<option value="a">a</option>
			<option value="b">b</option>
			<option value="c">c</option>
		</select>
		<input id="awaits" onInput={async (event) => {
			const field = event.currentTarget;
			const before = field.value;
			await Promise.resolve();
			log = `${log} ${before}>${field.value}`;
		}} />
		<input id="command" value="old" el={command} onKeyDown={(event) => {
			if (event.key !== 'Escape') return;
			log = `${log} ${command.value}`;
			command.value = '';
		}} />
		<input id="query" value={query} onInput={(event) => { query = event.currentTarget.value; }} onKeyDown={(event) => {
			if (event.key === 'Escape') query = '';
		}} />
		<input id="upper" value={upper} onInput={(event) => { upper = event.currentTarget.value.toUpperCase(); }} />
		<input id="saved" value={saved} onInput={async (event) => {
			const { value } = event.currentTarget;
			await new Promise((resolve) => setTimeout(resolve, 30));
			saved = value;
		}} />
		<input id="caret" onFocus={(event) => {
			const field = event.currentTarget;
			const end = field.value.length;
			field.setSelectionRange(end, end);
			log = `${log} caret${end}`;
		}} />
		<EarlyField id="child" onInput={(event) => { log = `${log} ${(event.target as HTMLInputElement).value}`; }} />
		<input id="draft" value={draft} onInput={async (event) => {
			const { value } = event.currentTarget;
			started++;
			await new Promise((resolve) => setTimeout(resolve, 3000));
			log = `${log} ${value}`;
		}} onKeyDown={(event) => { if (event.key === 'Escape') draft = ''; }} />
		<button id="clear" onClick={() => { draft = ''; }}>clear</button>
		<input type="radio" name="size" id="small" onChange={(event) => { log = `${log} ${event.currentTarget.checked}`; }} />
		<input type="radio" name="size" id="large" onChange={(event) => { log = `${log} ${event.currentTarget.checked}`; }} />
		<p id="started">{started}</p>
		<p id="draft-state">{draft}</p>
		<button id="save" onClick={() => { log = `${log} save:${query}`; }}>save</button>
		<p id="log">{log}</p>
		<p id="shown">{query}</p>
	</main>
}
