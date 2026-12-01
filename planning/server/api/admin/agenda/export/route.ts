import { readPdfFont } from '../../../../pdf-font.js'
import { requireRole } from '../../../../../lib/auth.js'
import { db } from '../../../../../lib/db.js'
import { agendaPeriod } from '../../../../../lib/agenda-period.js'
import { createAgendaPdf } from '../../../../../lib/agenda-pdf.js'
export async function GET(req: Request) {
    if (!(await requireRole(req, ['ADMIN']))) return Response.json({ error: 'Non autorisé' }, { status: 401 })
    const mode = new URL(req.url).searchParams.get('mode')
    const date = new URL(req.url).searchParams.get('date') || ''
    if (mode !== 'day' && mode !== 'week')
        return Response.json({ error: 'Choisissez une journée ou une semaine.' }, { status: 400 })
    let period: ReturnType<typeof agendaPeriod>
    try {
        period = agendaPeriod(date, mode)
    } catch {
        return Response.json({ error: 'Date invalide.' }, { status: 400 })
    }
    try {
        const slots = await db.slot.findMany({
            where: { startsAt: { lt: period.to }, endsAt: { gt: period.from } },
            include: {
                course: true,
                teacher: { select: { firstName: true, lastName: true } },
                bookings: {
                    where: { status: { in: ['BOOKED', 'COMPLETED'] } },
                    select: {
                        user: { select: { firstName: true, lastName: true, email: true, phone: true, language: true } },
                    },
                    orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }],
                },
            },
            orderBy: [{ startsAt: 'asc' }, { id: 'asc' }],
        })
        const bytes = await createAgendaPdf(
            slots.map((slot) => ({
                id: slot.id,
                startsAt: slot.startsAt,
                endsAt: slot.endsAt,
                course: slot.title || 'Séance',
                level: slot.course?.level ?? null,
                teacher: slot.teacher
                    ? `${slot.teacher.firstName} ${slot.teacher.lastName.toLocaleUpperCase('fr-FR')}`
                    : null,
                capacity: slot.capacity,
                blocked: slot.blocked,
                students: slot.bookings.map((booking) => booking.user),
            })),
            period,
            mode,
            await readPdfFont(),
        )
        return new Response(Buffer.from(bytes), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename="agenda-${mode === 'day' ? 'journee' : 'semaine'}-${period.firstDay}.pdf"`,
                'Cache-Control': 'private, no-store',
            },
        })
    } catch (error) {
        console.error('Échec de l’export PDF de l’agenda', error)
        return Response.json({ error: 'Impossible de générer le PDF.' }, { status: 500 })
    }
}
