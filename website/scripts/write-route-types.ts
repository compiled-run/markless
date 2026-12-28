// Writes the route types and the error lists that a dev or build run writes otherwise, so a fresh checkout can type-check.
import { promises as fs } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeRouteTypes } from '../../packages/router/src/vite/route-typegen.ts';
import { writeErrorLists } from '../tooling/errors.ts';

await Promise.all([writeRouteTypes(fs, resolve(dirname(fileURLToPath(import.meta.url)), '..')), writeErrorLists()]);
