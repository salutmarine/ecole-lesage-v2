import type { Prisma } from '@prisma/client'
import { db } from './db.js'
type Client = Prisma.TransactionClient
const millisecondsPerHour = 60 * 60 * 1000

function countBookingsInLocalPeriod(bookings: { slot: { startsAt: Date } }[], date: Date, week = false) {
    const start = new Date(date)
    const end = new Date(date)
    if (week) {
        const daysSinceMonday = (date.getDay() + 6) % 7
        start.setDate(date.getDate() - daysSinceMonday)
        end.setDate(date.getDate() + 6 - daysSinceMonday)
    }
    start.setHours(0, 0, 0, 0)
    end.setHours(23, 59, 59, 999)
    return bookings.filter(({ slot }) => slot.startsAt >= start && slot.startsAt <= end).length
}
export async function validateBooking(
    tx: Client,
    userId: string,
    entitlementId: string,
    slotId: string,
    excludeBookingId?: string,
    adminOverride = false,
    preservePurchasedCourse = false,
) {
    const [ent, slot] = await Promise.all([
        tx.entitlement.findUnique({
            where: { id: entitlementId },
            include: { course: true },
        }),
        tx.slot.findUnique({
            where: { id: slotId },
            include: { bookings: { where: { status: 'BOOKED' } } },
        }),
    ])
    if (!ent || ent.userId !== userId || ent.status !== 'ACTIVE')
        throw Error('Droit de réservation introuvable ou suspendu.')
    if (!slot || slot.blocked || slot.hiddenFromStudents) throw Error('Créneau indisponible.')
    if (slot.startsAt >= slot.endsAt) throw Error('Créneau invalide.')
    if (slot.startsAt < new Date()) throw Error('Le créneau est passé.')
    if (slot.startsAt >= ent.expiresAt) throw Error('Le cours a expiré.')
    if (slot.startsAt < ent.purchaseDate) throw Error('Créneau antérieur à l’achat.')
    const bookingDelayHours = ent.course.bookingDelayHours ?? 72
    if (
        !adminOverride &&
        slot.startsAt.getTime() < ent.purchaseDate.getTime() + bookingDelayHours * millisecondsPerHour
    )
        throw Error(`Réservation possible ${bookingDelayHours} h après l’achat.`)
    const block = await tx.blockout.findFirst({
        where: { startsAt: { lt: slot.endsAt }, endsAt: { gt: slot.startsAt } },
    })
    if (block) throw Error('Une indisponibilité bloque ce créneau.')
    if (slot.bookings.filter((b) => b.id !== excludeBookingId).length >= slot.capacity)
        throw Error('Ce créneau est complet.')
    const active = await tx.booking.findMany({
        where: {
            userId,
            status: 'BOOKED',
            id: excludeBookingId ? { not: excludeBookingId } : undefined,
        },
        include: { slot: true },
    })
    if (active.some((b) => b.slot.startsAt < slot.endsAt && b.slot.endsAt > slot.startsAt))
        throw Error('Vous avez déjà une réservation à cet horaire.')
    const used = await tx.booking.count({
        where: {
            entitlementId,
            status: { in: ['BOOKED', 'COMPLETED'] },
            id: excludeBookingId ? { not: excludeBookingId } : undefined,
        },
    })
    if (used >= ent.totalSessions) throw Error('Aucune séance restante.')
    const sameCourse = active.filter((b) => b.courseId === ent.courseId)
    if (!adminOverride) {
        if (ent.course.maxPerDay > 0 && countBookingsInLocalPeriod(sameCourse, slot.startsAt) >= ent.course.maxPerDay)
            throw Error('Limite quotidienne atteinte.')
        if (ent.course.maxPerWeek > 0 && countBookingsInLocalPeriod(sameCourse, slot.startsAt, true) >= ent.course.maxPerWeek)
            throw Error('Limite hebdomadaire atteinte.')
        if (
            ent.course.minGapHours > 0 &&
            sameCourse.some(
                (b) => Math.abs(b.slot.startsAt.getTime() - slot.startsAt.getTime()) < ent.course.minGapHours * millisecondsPerHour,
            )
        )
            throw Error(`Respectez ${ent.course.minGapHours}h entre deux séances.`)
    }
    return { ent, slot }
}
export async function book(userId: string, entitlementId: string, slotId: string, adminOverride = false) {
    return db.$transaction(
        async (tx) => {
            // PostgreSQL advisory lock serializes reservations of a slot and protects its capacity.
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${slotId}))`
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${entitlementId}))`
            const { ent } = await validateBooking(tx, userId, entitlementId, slotId, undefined, adminOverride)
            return tx.booking.create({
                data: { userId, entitlementId, courseId: ent.courseId, slotId },
                include: { course: { select: { cancellationHours: true } } },
            })
        },
        { isolationLevel: 'Serializable', timeout: 10000 },
    )
}
