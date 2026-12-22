import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// One self-contained HTML file: no server, no network requests while playing.
export default defineConfig({ plugins: [viteSingleFile()] })
