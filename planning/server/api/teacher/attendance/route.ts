import { requireRole } from '../../../../lib/auth.js'
import { db } from '../../../../lib/db.js'
import { z } from 'zod'

const schema = z.object({
    bookingId: z.string().min(1),
    attendance: z.enum(['UNMARKED', 'PRESENT', 'ABSENT']),
})
export async function PATCH(req: Request) {
    const actor = await requireRole(req, ['TEACHER'])
    if (!actor) return Response.json({ error: 'Non autorisé' }, { status: 401 })
    try {
        const { bookingId, attendance } = schema.parse(await req.json())
        const result = await db.booking.updateMany({
            where: { id: bookingId, status: { in: ['BOOKED', 'COMPLETED'] }, teacherId: actor.id },
            data: { attendance },
        })
        if (!result.count)
            return Response.json(
                { error: 'Inscription introuvable ou séance non affectée à votre compte.' },
                { status: 404 },
            )
        return Response.json({ attendance })
    } catch (error) {
        return Response.json(
            { error: error instanceof z.ZodError ? 'Pointage invalide.' : 'Impossible d’enregistrer le pointage.' },
            { status: 400 },
        )
    }
}
