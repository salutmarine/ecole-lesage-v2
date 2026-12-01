import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { fileURLToPath } from 'node:url'
import sirv from 'sirv'
import { routes } from './routes.js'

const development = process.argv.includes('--dev')
const port = Number(process.env.PORT ?? 3000)
const host = process.env.HOST ?? (development ? 'localhost' : '0.0.0.0')
const origin = 'http://localhost:' + port

async function api(req: IncomingMessage, res: ServerResponse, url: URL, pathname: string) {
    try {
        const method = req.method ?? 'GET'
        const route = routes.get(pathname)
        const key = method === 'HEAD' ? 'GET' : method
        const handler = route && Object.hasOwn(route, key) ? route[key] : undefined
        let response: Response
        if (!route) {
            response = Response.json({ error: 'Route introuvable.' }, { status: 404 })
        } else if (!handler) {
            response = Response.json(
                { error: 'Méthode non autorisée.' },
                {
                    status: 405,
                    headers: {
                        Allow: Object.keys(route)
                            .flatMap((key) => (key === 'GET' ? ['GET', 'HEAD'] : [key]))
                            .join(', '),
                    },
                },
            )
        } else {
            const headers = new Headers()
            for (const [name, value] of Object.entries(req.headers)) {
                if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value)
            }
            const init: RequestInit & { duplex?: 'half' } = { method, headers }
            if (method !== 'GET' && method !== 'HEAD') {
                init.body = Readable.toWeb(req) as ReadableStream<Uint8Array>
                init.duplex = 'half'
            }
            response = await handler(new Request(url, init))
        }

        res.statusCode = response.status
        res.setHeader('Cache-Control', 'private, no-store')
        response.headers.forEach((value, name) => {
            if (name !== 'set-cookie') res.setHeader(name, value)
        })
        const cookies = response.headers.getSetCookie()
        if (cookies.length) res.setHeader('Set-Cookie', cookies)
        if (!response.body || method === 'HEAD') {
            await response.body?.cancel()
            res.end()
        } else {
            await pipeline(Readable.fromWeb(response.body as import('node:stream/web').ReadableStream), res)
        }
    } catch (error) {
        console.error(error)
        if (!res.headersSent && !res.destroyed) {
            res.writeHead(500, { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' })
            res.end(JSON.stringify({ error: 'Erreur interne.' }))
        } else {
            res.destroy()
        }
    }
}

const server = createServer((req, res) => {
    if (!req.url?.startsWith('/') || req.url.startsWith('//')) {
        res.writeHead(400).end()
        return
    }
    const url = new URL(origin + req.url)
    const pathname = url.pathname.replace(/\/+$/, '')
    if (pathname === '/api' || pathname.startsWith('/api/')) {
        void api(req, res, url, pathname)
    } else {
        serve(req, res, () => {
            res.writeHead(404).end()
        })
    }
})

async function frontend() {
    if (development) {
        const { createServer } = await import('vite')
        const vite = await createServer({ configLoader: 'native', server: { middlewareMode: true, ws: { server } } })
        return vite.middlewares
    }
    return sirv(fileURLToPath(new URL('../../dist', import.meta.url)), {
        single: true,
        etag: true,
    })
}

const serve = await frontend()
server.listen(port, host, () => console.log('Planning sur http://' + host + ':' + port))
