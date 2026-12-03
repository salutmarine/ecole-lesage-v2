import { requireRole } from '../../../lib/auth.js'
import { cancelBooking, moveBooking } from '../../../lib/booking-management.js'
import { book } from '../../../lib/booking.js'
import { z } from 'zod'
const createSchema = z.object({
    entitlementId: z.string(),
    slotId: z.string(),
    userId: z.string().optional(),
})
export async function POST(req: Request) {
    const actor = await requireRole(req, ['STUDENT', 'ADMIN'])
    if (!actor) return Response.json({ error: 'Non autorisé' }, { status: 401 })
    try {
        const data = createSchema.parse(await req.json())
        const userId = actor.role === 'ADMIN' ? data.userId || actor.id : actor.id
        const { course, ...booking } = await book(userId, data.entitlementId, data.slotId, actor.role === 'ADMIN')
        return Response.json({ ...booking, cancellationHours: course.cancellationHours }, { status: 201 })
    } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : 'Erreur' }, { status: 400 })
    }
}
export async function DELETE(req: Request) {
    const actor = await requireRole(req, ['STUDENT', 'ADMIN'])
    if (!actor) return Response.json({ error: 'Non autorisé' }, { status: 401 })
    try {
        const { id } = z.object({ id: z.string() }).parse(await req.json())
        await cancelBooking(actor, id)
        return Response.json({ ok: true })
    } catch (e) {
        return Response.json({ error: e instanceof Error ? e.message : 'Erreur' }, { status: 400 })
    }
}

export async function PATCH(req: Request) {
    const actor = await requireRole(req, ['STUDENT', 'ADMIN'])
    if (!actor) return Response.json({ error: 'Non autorisé' }, { status: 401 })
    try {
        const { id, slotId, entitlementId, teacherId } = z
            .object({
                id: z.string().min(1),
                slotId: z.string().min(1),
                entitlementId: z.string().min(1).optional(),
                teacherId: z.string().min(1).nullable().optional(),
            })
            .parse(await req.json())
        if ((entitlementId !== undefined || teacherId !== undefined) && actor.role !== 'ADMIN')
            return Response.json({ error: 'Non autorisé' }, { status: 403 })
        const booking = await moveBooking(actor, id, slotId, entitlementId, teacherId)
        return Response.json({
            id: booking.id,
            slotId: booking.slotId,
            entitlementId: booking.entitlementId,
            course: booking.course.name,
            level: booking.course.level,
            date: booking.slot.startsAt.toISOString(),
            endsAt: booking.slot.endsAt.toISOString(),
            status: booking.status,
            cancellationHours: booking.course.cancellationHours,
            teacherId: booking.teacherId,
            teacher: booking.teacher
                ? `${booking.teacher.firstName} ${booking.teacher.lastName.toLocaleUpperCase('fr-FR')}`
                : null,
        })
    } catch (error) {
        return Response.json(
            { error: error instanceof Error ? error.message : 'Déplacement impossible.' },
            { status: 400 },
        )
    }
}
