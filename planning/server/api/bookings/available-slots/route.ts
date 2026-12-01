import { requireRole } from '../../../../lib/auth.js'
import { db } from '../../../../lib/db.js'
import { managedBooking } from '../../../../lib/booking-management.js'
import { validateBooking } from '../../../../lib/booking.js'
export async function GET(req: Request) {
    const actor = await requireRole(req, ['STUDENT', 'ADMIN'])
    if (!actor) return Response.json({ error: 'Non autorisé' }, { status: 401 })
    const id = new URL(req.url).searchParams.get('bookingId')
    if (!id) return Response.json({ error: 'Réservation manquante.' }, { status: 400 })
    try {
        const result = await db.$transaction(
            async (tx) => {
                const booking = await managedBooking(tx, id, actor)
                const entitlementId =
                    actor.role === 'ADMIN'
                        ? new URL(req.url).searchParams.get('entitlementId') || booking.entitlementId
                        : booking.entitlementId
                const slots = await tx.slot.findMany({
                    where: {
                        ...(actor.role === 'ADMIN' ? {} : { id: { not: booking.slotId } }),
                        blocked: false,
                        hiddenFromStudents: false,
                        startsAt: { gt: new Date() },
                    },
                    include: { teacher: true },
                    orderBy: { startsAt: 'asc' },
                })
                const available = []
                for (const slot of slots) {
                    try {
                        await validateBooking(
                            tx,
                            booking.userId,
                            entitlementId,
                            slot.id,
                            id,
                            actor.role === 'ADMIN',
                            actor.role === 'ADMIN',
                        )
                    } catch {
                        continue
                    }
                    available.push({
                        id: slot.id,
                        startsAt: slot.startsAt.toISOString(),
                        endsAt: slot.endsAt.toISOString(),
                        teacher: slot.teacher
                            ? `${slot.teacher.firstName} ${slot.teacher.lastName.toLocaleUpperCase('fr-FR')}`
                            : null,
                    })
                }
                return available
            },
            { timeout: 15000 },
        )
        return Response.json(result, { headers: { 'Cache-Control': 'no-store' } })
    } catch (error) {
        return Response.json(
            { error: error instanceof Error ? error.message : 'Chargement impossible.' },
            { status: 400 },
        )
    }
}
