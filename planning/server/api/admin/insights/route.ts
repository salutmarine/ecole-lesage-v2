import { requireRole } from '../../../../lib/auth.js'
import { db } from '../../../../lib/db.js'
import { buildAdminInsights } from '../../../../lib/admin-insights.js'

export async function GET(req: Request) {
    if (!(await requireRole(req, ['ADMIN']))) return Response.json({ error: 'Non autorisé.' }, { status: 401 })

    const now = new Date()
    const [people, courses, enrollments, slots, bookings] = await db.$transaction([
        db.user.findMany({
            where: { role: { in: ['STUDENT', 'TEACHER'] } },
            select: { id: true, firstName: true, lastName: true, role: true },
        }),
        db.course.findMany({ select: { id: true, name: true } }),
        db.entitlement.findMany({ select: { userId: true, courseId: true }, distinct: ['userId', 'courseId'] }),
        db.slot.findMany({
            where: { endsAt: { lte: now }, blocked: false, hiddenFromStudents: false },
            select: { id: true, startsAt: true, endsAt: true, capacity: true, blocked: true },
        }),
        db.booking.findMany({
            where: { status: { in: ['BOOKED', 'COMPLETED'] } },
            select: { userId: true, courseId: true, slotId: true, teacherId: true, status: true, attendance: true },
        }),
    ], { isolationLevel: 'RepeatableRead' })

    return Response.json(buildAdminInsights({ people, courses, enrollments, slots, bookings }, +now), {
        headers: { 'Cache-Control': 'private, no-store' },
    })
}
