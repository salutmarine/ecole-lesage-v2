import { SignJWT, jwtVerify } from 'jose'
import { db } from './db.js'

const sessionName = 'ecole_session'
const key = () => new TextEncoder().encode(process.env.SESSION_SECRET || 'development-only-secret-not-for-production')

export async function sessionUser(req: Request) {
    const cookie = (req.headers.get('cookie') ?? '')
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(sessionName + '='))
    if (!cookie) return null

    let userId: string | undefined
    try {
        const { payload } = await jwtVerify(cookie.slice(sessionName.length + 1), key())
        userId = payload.sub
    } catch {
        return null
    }
    return userId ? db.user.findUnique({ where: { id: userId } }) : null
}

export function sessionCookie(token: string, maxAge: number) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
    return sessionName + '=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + maxAge + secure
}

export async function createSession(userId: string) {
    const token = await new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(userId)
        .setIssuedAt()
        .setExpirationTime('7d')
        .sign(key())
    return sessionCookie(token, 604800)
}

export async function requireRole(req: Request, roles: string[]) {
    const user = await sessionUser(req)
    return user && roles.includes(user.role) ? user : null
}
