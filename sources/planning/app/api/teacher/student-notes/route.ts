import { NextRequest, NextResponse } from 'next/server'
import { requireRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { createStudentNote, noteBookingId } from '@/lib/student-notes'

function findStudentBooking(bookingId: string) {
    return db.booking.findFirst({
        where: { id: bookingId, status: { in: ['BOOKED', 'COMPLETED'] }, user: { role: 'STUDENT' } },
        select: { userId: true },
    })
}

const noteFields = { id: true, authorName: true, text: true, createdAt: true } as const

export async function GET(req: NextRequest) {
    if (!(await requireRole(['ADMIN', 'TEACHER']))) return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 })
    const bookingId = noteBookingId.safeParse(req.nextUrl.searchParams.get('bookingId'))
    if (!bookingId.success) return NextResponse.json({ error: 'Inscription invalide.' }, { status: 400 })
    try {
        const booking = await findStudentBooking(bookingId.data)
        if (!booking) return NextResponse.json({ error: 'Inscription introuvable.' }, { status: 404 })
        const notes = await db.studentNote.findMany({
            where: { studentId: booking.userId },
            select: noteFields,
            orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        })
        return NextResponse.json(notes, { headers: { 'Cache-Control': 'no-store' } })
    } catch {
        return NextResponse.json({ error: 'Impossible de charger les notes.' }, { status: 500 })
    }
}

export async function POST(req: NextRequest) {
    const actor = await requireRole(['TEACHER'])
    if (!actor) return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 })
    const parsed = createStudentNote.safeParse(await req.json().catch(() => null))
    if (!parsed.success) return NextResponse.json({ error: 'Note invalide.' }, { status: 400 })
    try {
        const booking = await findStudentBooking(parsed.data.bookingId)
        if (!booking) return NextResponse.json({ error: 'Inscription introuvable.' }, { status: 404 })
        const note = await db.studentNote.create({
            data: {
                studentId: booking.userId,
                authorName: `${actor.firstName} ${actor.lastName}`,
                text: parsed.data.text,
            },
            select: noteFields,
        })
        return NextResponse.json(note, { status: 201 })
    } catch {
        return NextResponse.json({ error: 'Impossible d’enregistrer la note.' }, { status: 500 })
    }
}
