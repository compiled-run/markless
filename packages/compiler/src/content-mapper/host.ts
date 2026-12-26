// TypeScript starts this file through `typescript.contentMapper` in package.json; standard output carries only the protocol.
import { Console } from 'node:console';
import process from 'node:process';
import { connect } from './connection.ts';
import { ContentMapper } from './mapper.ts';

globalThis.console = new Console(process.stderr);
process.stdin.on(
	'data',
	connect(new ContentMapper(), (bytes) => process.stdout.write(bytes)),
);
