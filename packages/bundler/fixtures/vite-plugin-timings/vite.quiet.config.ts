import { defineConfig } from 'vite';
import { markless } from '@markless/bundler/vite';
import { bundlerCheck } from './bundler-check.ts';

export default defineConfig({ plugins: [bundlerCheck, markless()] });
