import { readPdfFont } from '../../../../pdf-font.js'
import { requireRole } from '../../../../../lib/auth.js'
import { db } from '../../../../../lib/db.js'
import { createAttendancePdf } from '../../../../../lib/agenda-pdf.js'
import { attestedAttendance, attestedBookingStatuses } from '../../../../../lib/student-attendance.js'

export async function GET(req: Request) {
    if (!(await requireRole(req, ['ADMIN']))) return Response.json({ error: 'Non autorisé.' }, { status: 401 })
    const studentId = new URL(req.url).searchParams.get('studentId')
    if (!studentId) return Response.json({ error: 'Étudiant manquant.' }, { status: 400 })
    try {
        const student = await db.user.findUnique({
            where: { id: studentId, role: 'STUDENT' },
            select: {
                firstName: true,
                lastName: true,
                bookings: {
                    where: { attendance: attestedAttendance, status: { in: [...attestedBookingStatuses] } },
                    select: {
                        course: { select: { name: true } },
                        slot: { select: { startsAt: true, endsAt: true } },
                    },
                    orderBy: [{ slot: { startsAt: 'asc' } }, { id: 'asc' }],
                },
            },
        })
        if (!student) return Response.json({ error: 'Étudiant introuvable.' }, { status: 404 })
        const bytes = await createAttendancePdf(
            student,
            student.bookings.map(({ course, slot }) => ({ course: course.name, ...slot })),
            await readPdfFont(),
        )
        return new Response(Buffer.from(bytes), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': 'attachment; filename="feuille-emargement.pdf"',
                'Cache-Control': 'private, no-store',
            },
        })
    } catch (error) {
        console.error('Échec de l’export PDF de l’émargement', error)
        return Response.json({ error: 'Impossible de générer la feuille d’émargement.' }, { status: 500 })
    }
}
