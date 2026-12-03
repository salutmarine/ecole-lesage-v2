import { useState } from 'react'
import { downloadPdf } from '@/lib/download-pdf'
import { attendanceFilename, isAttestedSession } from '@/lib/student-attendance'
import Toast from '@/components/toast'

type Booking = {
    id: string
    course: string
    startsAt: string
    endsAt: string
    attendance: string
    status: string
}

export default function StudentAttendance({
    studentId,
    studentName,
    entitlementId,
    course,
    bookings,
}: {
    studentId: string
    studentName: string
    entitlementId: string
    course: string
    bookings: Booking[]
}) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState<{ id: number; message: string } | null>(null)
    const hasConfirmedAttendance = bookings.some(isAttestedSession)

    async function download() {
        if (busy) return
        if (!hasConfirmedAttendance) {
            setError((previous) => ({
                id: (previous?.id ?? 0) + 1,
                message: 'Aucune séance avec présence confirmée.',
            }))
            return
        }
        setBusy(true)
        setError(null)
        try {
            await downloadPdf(
                `/api/admin/students/attendance?${new URLSearchParams({ studentId, entitlementId })}`,
                attendanceFilename(course, studentName),
            )
        } catch (error) {
            setError({ id: 1, message: error instanceof Error ? error.message : 'Export impossible.' })
        } finally {
            setBusy(false)
        }
    }

    return (
        <section className="student_history_details">
            <h4>Feuille d’émargement</h4>
            <button className="btn btn-medium" type="button" disabled={busy} onClick={() => void download()}>
                {busy ? 'Génération du PDF…' : 'Exporter la feuille d’émargement (PDF)'}
            </button>
            {error && <Toast key={error.id} message={error.message} variant="error" />}
        </section>
    )
}
