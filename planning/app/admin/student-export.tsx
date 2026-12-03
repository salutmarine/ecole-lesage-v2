import { useState } from 'react'
import type { SheetData } from 'write-excel-file/browser'
import Toast from '@/components/toast'
import { parisDate } from '@/lib/agenda-period'
import type { StudentEntitlement } from './student-credits'

type Student = {
    firstName: string
    lastName: string
    email: string
    phone: string | null
    entitlements: StudentEntitlement[]
}

const headers = ['Nom', 'Prénom', 'Email', 'Téléphone', 'Date de première séance', 'Date de dernière séance', 'Cours achetés']

function dateCell(date?: string) {
    return date ? { value: new Date(parisDate(new Date(date))), format: 'dd/mm/yyyy' } : null
}

function studentRows(students: Student[]): SheetData {
    const ordered = [...students].sort((a, b) =>
        a.lastName.localeCompare(b.lastName, 'fr') || a.firstName.localeCompare(b.firstName, 'fr'),
    )
    return [
        headers.map((value) => ({ value, fontWeight: 'bold', backgroundColor: '#eeeeee' })),
        ...ordered.map((student) => {
            const dates = student.entitlements
                .flatMap((entitlement) => entitlement.bookings)
                .filter((booking) => booking.status === 'BOOKED' || booking.status === 'COMPLETED')
                .map((booking) => booking.startsAt)
                .sort((a, b) => Date.parse(a) - Date.parse(b))
            const courses = new Map(student.entitlements.map((entitlement) => [entitlement.courseId, entitlement.course]))
            return [
                student.lastName,
                student.firstName,
                student.email,
                student.phone ?? '',
                dateCell(dates[0]),
                dateCell(dates.at(-1)),
                { value: [...courses.values()].sort((a, b) => a.localeCompare(b, 'fr')).join(' · '), wrap: true },
            ]
        }),
    ]
}

export default function StudentExport({ students }: { students: Student[] }) {
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState(false)

    async function download() {
        if (busy) return
        setBusy(true)
        setError(false)
        try {
            const { default: writeExcelFile } = await import('write-excel-file/browser')
            await writeExcelFile(studentRows(students), {
                sheet: 'Étudiants',
                stickyRowsCount: 1,
                columns: [22, 20, 34, 24, 26, 26, 65].map((width) => ({ width })),
            }).toFile('etudiants.xlsx')
        } catch {
            setError(true)
        } finally {
            setBusy(false)
        }
    }

    return (
        <>
            <button type="button" className="btn btn-medium secondary" disabled={busy || students.length === 0} onClick={() => void download()}>
                {busy ? 'Export en cours…' : 'Exporter les étudiants'}
            </button>
            {error && <Toast message="Impossible d’exporter les étudiants." variant="error" />}
        </>
    )
}
