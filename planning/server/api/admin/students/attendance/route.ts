import { readAttendancePdfAssets } from '../../../../pdf-font.js'
import { requireRole } from '../../../../../lib/auth.js'
import { db } from '../../../../../lib/db.js'
import { createAttendancePdf } from '../../../../../lib/agenda-pdf.js'
import { attendanceFilename, attestedAttendance, attestedBookingStatuses } from '../../../../../lib/student-attendance.js'

export async function GET(req: Request) {
    if (!(await requireRole(req, ['ADMIN']))) return Response.json({ error: 'Non autorisé.' }, { status: 401 })
    const { searchParams } = new URL(req.url)
    const studentId = searchParams.get('studentId')
    const entitlementId = searchParams.get('entitlementId')
    if (!studentId || !entitlementId) return Response.json({ error: 'Étudiant ou cours manquant.' }, { status: 400 })
    try {
        const entitlement = await db.entitlement.findUnique({
            where: { id: entitlementId, userId: studentId, user: { role: 'STUDENT' } },
            select: {
                user: { select: { firstName: true, lastName: true } },
                course: { select: { name: true } },
                bookings: {
                    where: { attendance: attestedAttendance, status: { in: [...attestedBookingStatuses] } },
                    select: {
                        slot: { select: { startsAt: true, endsAt: true } },
                    },
                    orderBy: [{ slot: { startsAt: 'asc' } }, { id: 'asc' }],
                },
            },
        })
        if (!entitlement) return Response.json({ error: 'Cours de l’étudiant introuvable.' }, { status: 404 })
        const bytes = await createAttendancePdf(
            entitlement.user,
            entitlement.course.name,
            entitlement.bookings.map(({ slot }) => slot),
            await readAttendancePdfAssets(),
        )
        const filename = attendanceFilename(
            entitlement.course.name,
            `${entitlement.user.lastName} ${entitlement.user.firstName}`,
        )
        return new Response(Buffer.from(bytes), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': `attachment; filename="${filename}"`,
                'Cache-Control': 'private, no-store',
            },
        })
    } catch (error) {
        console.error('Échec de l’export PDF de l’émargement', error)
        return Response.json({ error: 'Impossible de générer la feuille d’émargement.' }, { status: 500 })
    }
}
