'use client'

import { formatCourseName } from '@/lib/course-name'
import { useState } from 'react'
import { downloadPdf } from '@/lib/download-pdf'
import { attendanceDate, attendanceTime, isAttestedSession } from '@/lib/student-attendance'

type Booking = {
    id: string
    course: string
    startsAt: string
    endsAt: string
    attendance: string
    status: string
}

export default function StudentAttendance({ studentId, bookings }: { studentId: string; bookings: Booking[] }) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    const sessions = bookings
        .filter(isAttestedSession)
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id))

    async function download() {
        if (busy) return
        setBusy(true)
        setError('')
        try {
            await downloadPdf(
                `/api/admin/students/attendance?${new URLSearchParams({ studentId })}`,
                'feuille-emargement.pdf',
            )
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Export impossible.')
        } finally {
            setBusy(false)
        }
    }

    return (
        <section className="profile_assignments">
            <h3>Émargement</h3>
            <button className="btn btn-medium" type="button" disabled={busy} onClick={() => void download()}>
                {busy ? 'Génération du PDF…' : 'Exporter la feuille d’émargement (PDF)'}
            </button>
            {error && <p className="error" role="alert">{error}</p>}
            {sessions.length ? (
                <details className="student_history_details">
                    <summary>
                        {sessions.length} séance{sessions.length === 1 ? '' : 's'} avec présence confirmée
                    </summary>
                    <ul className="student_booking_history">
                        {sessions.map((session) => {
                            const start = new Date(session.startsAt)
                            return (
                                <li key={session.id}>
                                    <strong>{formatCourseName(session.course)}</strong>
                                    <div className="muted">
                                        <time dateTime={session.startsAt}>
                                            {attendanceDate.format(start)} · {attendanceTime.format(start)}
                                        </time>
                                        {' – '}
                                        <time dateTime={session.endsAt}>
                                            {attendanceTime.format(new Date(session.endsAt))}
                                        </time>
                                        {' · Présent'}
                                    </div>
                                </li>
                            )
                        })}
                    </ul>
                </details>
            ) : (
                <p className="muted">Aucune séance avec présence confirmée.</p>
            )}
        </section>
    )
}
