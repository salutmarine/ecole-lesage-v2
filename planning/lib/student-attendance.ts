export const attestedAttendance = 'PRESENT'
export const attestedBookingStatuses = ['BOOKED', 'COMPLETED'] as const

export function isAttestedSession(booking: { attendance: string; status: string }) {
    return booking.attendance === attestedAttendance && attestedBookingStatuses.some((status) => status === booking.status)
}

function filenamePart(value: string) {
    return value
        .toLowerCase()
        .normalize('NFKD')
        .replaceAll('œ', 'oe')
        .replaceAll('æ', 'ae')
        .replace(/[^a-z0-9]/g, '')
}

export function attendanceFilename(course: string, studentName: string) {
    return `emargement-${filenamePart(studentName) || 'etudiant'}-${filenamePart(course) || 'cours'}.pdf`
}

export const attendanceDate = new Intl.DateTimeFormat('fr-FR', {
    dateStyle: 'long',
    timeZone: 'Europe/Paris',
})

export const attendanceTime = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Paris',
})
