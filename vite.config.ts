import { defineConfig } from 'vite';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { realtime } from './vite-realtime';
export default defineConfig({ plugins: [svelte(), realtime()], server: { watch: { ignored: ['**/*.lnk', '**/data/**'] } } });
