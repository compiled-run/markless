// Builds the app in the working directory; run by Node, Bun or Deno, so it uses nothing only one of them has.
import { createBuilder } from 'vite';

const builder = await createBuilder({ root: process.cwd(), logLevel: 'warn' }, null);
await builder.buildApp();
