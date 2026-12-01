import { createHash, timingSafeEqual } from 'node:crypto'
import { sendReminders } from '../../../../lib/reminders.js'

export async function GET(req: Request) {
    const secret = process.env.CRON_SECRET
    if (!secret) return Response.json({ error: 'Rappels non configurés.' }, { status: 503 })
    const hash = (value: string) => createHash('sha256').update(value).digest()
    if (!timingSafeEqual(hash(req.headers.get('authorization') || ''), hash(`Bearer ${secret}`)))
        return Response.json({ error: 'Non autorisé' }, { status: 401 })
    if (!process.env.SMTP_HOST || !process.env.MAIL_FROM)
        return Response.json({ error: 'Service email non configuré.' }, { status: 503 })
    try {
        const result = await sendReminders()
        return Response.json(result, { status: result.failed ? 502 : 200 })
    } catch {
        return Response.json({ error: 'Impossible d’envoyer les rappels.' }, { status: 500 })
    }
}
export const POST = GET
