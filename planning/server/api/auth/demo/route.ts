import { db } from '../../../../lib/db.js'
import { createSession } from '../../../../lib/auth.js'
export async function POST(req: Request) {
    if (process.env.DEMO_AUTH !== 'true')
        return new Response(null, { status: 303, headers: { Location: '/?error=disabled' } })
    const form = await req.formData()
    const roles = { admin: 'ADMIN', prof: 'TEACHER', etudiant: 'STUDENT' } as const
    const login = String(form.get('login') || '')
        .trim()
        .toLowerCase()
    const role = Object.hasOwn(roles, login) ? roles[login as keyof typeof roles] : undefined
    if (!role) return new Response(null, { status: 303, headers: { Location: '/?error=login' } })
    const user =
        role === 'TEACHER'
            ? ((await db.user.findFirst({ where: { role, email: 'camille.moreau@professeurs.example.test' } })) ??
              (await db.user.findFirst({ where: { role, email: 'prof@ecole.test' } })))
            : await db.user.findFirst({ where: { role } })
    if (!user) return new Response(null, { status: 303, headers: { Location: '/?error=account' } })
    return new Response(null, {
        status: 303,
        headers: {
            Location: role === 'ADMIN' ? '/admin/planning' : role === 'TEACHER' ? '/teacher' : '/student',
            'Set-Cookie': await createSession(user.id),
        },
    })
}
