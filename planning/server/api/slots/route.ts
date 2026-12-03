import { db } from '../../../lib/db.js'
import { requireRole } from '../../../lib/auth.js'
export async function GET(req: Request) {
    const user = await requireRole(req, ['ADMIN', 'STUDENT', 'TEACHER'])
    if (!user) return Response.json({ error: 'Non autorisé' }, { status: 401 })
    const month = new URL(req.url).searchParams.get('month')
    if (!month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month))
        return Response.json({ error: 'Mois invalide (YYYY-MM)' }, { status: 400 })
    const [y, m] = month.split('-').map(Number)
    const from = new Date(y, m - 1, 1),
        to = new Date(y, m, 1)
    const slots = await db.slot.findMany({
        where: {
            startsAt: { gte: from, lt: to },
            ...(user.role === 'STUDENT' && { hiddenFromStudents: false }),
        },
        include: {
            course: true,
            teachers: { select: { id: true, firstName: true, lastName: true } },
            teacher: { select: { id: true, firstName: true, lastName: true } },
            _count: { select: { bookings: { where: { status: { in: ['BOOKED', 'COMPLETED'] } } } } },
            bookings: {
                where: {
                    status: { in: ['BOOKED', 'COMPLETED'] },
                    ...(user.role !== 'STUDENT' ? {} : { id: { in: [] } }),
                },
                select: {
                    id: true,
                    entitlementId: true,
                    teacherId: true,
                    teacher: { select: { id: true, firstName: true, lastName: true } },
                    course: { select: { name: true, level: true } },
                    status: true,
                    attendance: true,
                    entitlement: {
                        select: {
                            totalSessions: true,
                            bookings: {
                                where: { status: { not: 'CANCELLED' } },
                                select: { slot: { select: { startsAt: true } } },
                            },
                        },
                    },
                    user: {
                        select: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            email: true,
                            phone: true,
                            language: true,
                            _count: { select: { followUpNotes: true } },
                            entitlements: {
                                select: {
                                    courseId: true,
                                    totalSessions: true,
                                    status: true,
                                    purchaseDate: true,
                                    expiresAt: true,
                                    _count: {
                                        select: {
                                            bookings: {
                                                where: {
                                                    status: { not: 'CANCELLED' },
                                                    slot: { endsAt: { lte: new Date() } },
                                                },
                                            },
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
                orderBy: [{ user: { lastName: 'asc' } }, { user: { firstName: 'asc' } }],
            },
        },
        orderBy: { startsAt: 'asc' },
    })
    return Response.json(
        slots.map((s) => {
            const teachers = [
                ...new Map(
                    [
                        ...s.teachers,
                        ...(s.teacher ? [s.teacher] : []),
                        ...s.bookings.flatMap((booking) => (booking.teacher ? [booking.teacher] : [])),
                    ].map((teacher) => [
                        teacher.id,
                        { id: teacher.id, name: `${teacher.firstName} ${teacher.lastName.toLocaleUpperCase('fr-FR')}` },
                    ]),
                ).values(),
            ].sort((a, b) => a.name.localeCompare(b.name, 'fr'))
            return {
                id: s.id,
                courseId: s.courseId,
                course: 'Séance',
                title: s.title,
                hiddenFromStudents: s.hiddenFromStudents,
                level: s.course?.level ?? null,
                startsAt: s.startsAt.toISOString(),
                endsAt: s.endsAt.toISOString(),
                capacity: s.capacity,
                cancellationHours: s.course?.cancellationHours ?? 48,
                blocked: s.blocked,
                teacherId: s.teacherId,
                teachers: user.role === 'STUDENT' ? [] : teachers,
                teacher: user.role === 'STUDENT' ? null : teachers.map((teacher) => teacher.name).join(', ') || null,
                reserved: s._count.bookings,
                ...(user.role !== 'STUDENT'
                    ? {
                          students: s.bookings.map((booking) => ({
                              bookingId: booking.id,
                              notesCount: booking.user._count.followUpNotes,
                              entitlementId: booking.entitlementId,
                              teacherId: booking.teacherId,
                              teacher: booking.teacher
                                  ? `${booking.teacher.firstName} ${booking.teacher.lastName.toLocaleUpperCase('fr-FR')}`
                                  : null,
                              course: booking.course.name,
                              level: booking.course.level,
                              status: booking.status,
                              attendance: booking.attendance,
                              ...(user.role === 'TEACHER' && {
                                  courseProgress: {
                                      sessionNumber:
                                          1 +
                                          booking.entitlement.bookings.filter(
                                              ({ slot: other }) => other.startsAt < s.startsAt,
                                          ).length,
                                      total: booking.entitlement.totalSessions,
                                  },
                              }),
                              phone: booking.user.phone,
                              id: booking.user.id,
                              name: `${booking.user.firstName} ${booking.user.lastName.toLocaleUpperCase('fr-FR')}`,
                              email: booking.user.email,
                              language: booking.user.language,
                              sessions: booking.user.entitlements
                                  .filter(
                                      (entitlement) =>
                                          entitlement.status === 'ACTIVE' &&
                                          entitlement.purchaseDate <= new Date() &&
                                          entitlement.expiresAt > new Date(),
                                  )
                                  .reduce(
                                      (summary, entitlement) => ({
                                          total: summary.total + entitlement.totalSessions,
                                          remaining:
                                              summary.remaining +
                                              Math.max(0, entitlement.totalSessions - entitlement._count.bookings),
                                      }),
                                      { total: 0, remaining: 0 },
                                  ),
                          })),
                      }
                    : {}),
            }
        }),
        { headers: { 'Cache-Control': 'private, no-store' } },
    )
}
