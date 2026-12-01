import { requireRole } from '../../../../lib/auth.js'
import { db } from '../../../../lib/db.js'
import { createStudentNote, noteBookingId } from '../../../../lib/student-notes.js'

function findStudentBooking(bookingId: string) {
    return db.booking.findFirst({
        where: { id: bookingId, status: { in: ['BOOKED', 'COMPLETED'] }, user: { role: 'STUDENT' } },
        select: { userId: true },
    })
}

const noteFields = { id: true, authorName: true, text: true, createdAt: true } as const

export async function GET(req: Request) {
    if (!(await requireRole(req, ['ADMIN', 'TEACHER'])))
        return Response.json({ error: 'Non autorisé.' }, { status: 401 })
    const bookingId = noteBookingId.safeParse(new URL(req.url).searchParams.get('bookingId'))
    if (!bookingId.success) return Response.json({ error: 'Inscription invalide.' }, { status: 400 })
    try {
        const booking = await findStudentBooking(bookingId.data)
        if (!booking) return Response.json({ error: 'Inscription introuvable.' }, { status: 404 })
        const notes = await db.studentNote.findMany({
            where: { studentId: booking.userId },
            select: noteFields,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        })
        return Response.json(notes, { headers: { 'Cache-Control': 'no-store' } })
    } catch {
        return Response.json({ error: 'Impossible de charger les notes.' }, { status: 500 })
    }
}

export async function POST(req: Request) {
    const actor = await requireRole(req, ['TEACHER'])
    if (!actor) return Response.json({ error: 'Non autorisé.' }, { status: 401 })
    const parsed = createStudentNote.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return Response.json({ error: 'Note invalide.' }, { status: 400 })
    try {
        const booking = await findStudentBooking(parsed.data.bookingId)
        if (!booking) return Response.json({ error: 'Inscription introuvable.' }, { status: 404 })
        const note = await db.studentNote.create({
            data: {
                studentId: booking.userId,
                authorName: `${actor.firstName} ${actor.lastName}`,
                text: parsed.data.text,
            },
            select: noteFields,
        })
        return Response.json(note, { status: 201 })
    } catch {
        return Response.json({ error: 'Impossible d’enregistrer la note.' }, { status: 500 })
    }
}
