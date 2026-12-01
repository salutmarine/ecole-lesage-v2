import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { createAttendancePdf } from '@/lib/agenda-pdf'
import { attestedAttendance, attestedBookingStatuses } from '@/lib/student-attendance'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
    if (!(await requireRole(['ADMIN']))) return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 })
    const studentId = req.nextUrl.searchParams.get('studentId')
    if (!studentId) return NextResponse.json({ error: 'Étudiant manquant.' }, { status: 400 })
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
        if (!student) return NextResponse.json({ error: 'Étudiant introuvable.' }, { status: 404 })
        const bytes = await createAttendancePdf(
            student,
            student.bookings.map(({ course, slot }) => ({ course: course.name, ...slot })),
        )
        return new NextResponse(Buffer.from(bytes), {
            headers: {
                'Content-Type': 'application/pdf',
                'Content-Disposition': 'attachment; filename="feuille-emargement.pdf"',
                'Cache-Control': 'private, no-store',
            },
        })
    } catch (error) {
        console.error('Échec de l’export PDF de l’émargement', error)
        return NextResponse.json({ error: 'Impossible de générer la feuille d’émargement.' }, { status: 500 })
    }
}
