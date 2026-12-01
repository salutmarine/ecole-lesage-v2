import { resolve } from 'node:path'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => {
    const demo = mode === 'demo'
    const root = import.meta.dirname

    return {
        root: resolve(root, demo ? 'demo' : 'web'),
        envDir: root,
        base: demo ? (process.env.PAGES_BASE_PATH ?? '/ecole-lesage/') : '/',
        resolve: {
            alias: [
                ...(demo ? [{ find: '@/lib/client-api', replacement: resolve(root, 'demo/lib/client-api.ts') }] : []),
                { find: '@', replacement: root },
            ],
        },
        server: {
            fs: {
                allow: [root],
                deny: [
                    '.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.node-build/**',
                    '**/server/**', '**/lib/auth.ts', '**/lib/db.ts',
                ],
            },
        },
        build: {
            outDir: resolve(root, demo ? '.pages-build/out' : 'dist'),
            emptyOutDir: true,
        },
    }
})
