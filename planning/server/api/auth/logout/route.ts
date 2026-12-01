import { sessionCookie } from '../../../../lib/auth.js'

export async function POST() {
    return new Response(null, {
        status: 303,
        headers: { Location: '/', 'Set-Cookie': sessionCookie('', 0) },
    })
}
