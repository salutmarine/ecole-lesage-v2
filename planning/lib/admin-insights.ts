import { isActiveStudent } from './student-summary.js'

type Person = { id: string; firstName: string; lastName: string; role: string }
type Course = { id: string; name: string }
type Enrollment = { userId: string; courseId: string }
type Entitlement = Enrollment & Parameters<typeof isActiveStudent>[0][number]
type Slot = {
    id: string
    startsAt: Date | string
    endsAt: Date | string
    capacity: number
    blocked: boolean
    hiddenFromStudents?: boolean
}
type Booking = Enrollment & {
    slotId: string
    teacherId?: string | null
    status: string
    attendance: string
}
type InsightData = {
    people: Person[]
    courses: Course[]
    enrollments: Entitlement[]
    slots: Slot[]
    bookings: Booking[]
}

const weekdays = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche']
const parisWeekday = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long' })
const displayName = (person: Person) => `${person.firstName} ${person.lastName.toLocaleUpperCase('fr-FR')}`

export function buildAdminInsights(data: InsightData, now = Date.now()) {
    const people = new Map(data.people.map((person) => [person.id, person]))
    const studentList = data.people.filter((person) => person.role === 'STUDENT')
        .sort((a, b) => a.lastName.localeCompare(b.lastName, 'fr') || a.firstName.localeCompare(b.firstName, 'fr'))
        .map(({ id, firstName, lastName }) => ({ id, firstName, lastName }))
    const activeStudentIds = new Set<string>()
    const today = new Date(now)
    const thirtyDays = 30 * 24 * 60 * 60 * 1000
    const expiringCredits = new Map<string, { courseId: string; course: string; remaining: number; expiresAt: string }[]>()
    const studentsWithBookings = new Set(data.bookings.map((booking) => booking.userId))
    const recentSlots = new Set<string>()
    const last30Days = { absences: 0, attendanceRecorded: 0 }
    const courses = new Map(data.courses.map((course) => [
        course.id,
        { ...course, students: new Set<string>(), bookings: 0 },
    ]))
    const days = new Map(weekdays.map((name) => [name, { name, sessions: 0, seats: 0, reserved: 0 }]))
    const pastSlots = new Map<string, NonNullable<ReturnType<typeof days.get>>>()
    const attendance = new Map<string, number>()
    const teaching = new Map<string, Map<string, Set<string>>>()

    for (const enrollment of data.enrollments) {
        if (people.get(enrollment.userId)?.role !== 'STUDENT') continue
        const course = courses.get(enrollment.courseId)
        course?.students.add(enrollment.userId)
        if (!isActiveStudent([enrollment], today)) continue
        activeStudentIds.add(enrollment.userId)
        const expiresAt = new Date(enrollment.expiresAt)
        if (!course || +expiresAt > now + thirtyDays) continue
        const credits = expiringCredits.get(enrollment.userId) ?? []
        credits.push({ courseId: course.id, course: course.name, remaining: enrollment.remaining, expiresAt: expiresAt.toISOString() })
        expiringCredits.set(enrollment.userId, credits)
    }
    for (const slot of data.slots) {
        const endsAt = +new Date(slot.endsAt)
        if (slot.blocked || !(endsAt <= now)) continue
        if (endsAt >= now - thirtyDays) recentSlots.add(slot.id)
        if (slot.hiddenFromStudents || slot.capacity <= 0) continue
        const day = days.get(parisWeekday.format(new Date(slot.startsAt)))
        if (!day) continue
        day.sessions++
        day.seats += slot.capacity
        pastSlots.set(slot.id, day)
    }

    let reservations = 0
    for (const booking of data.bookings) {
        if (booking.status !== 'BOOKED' && booking.status !== 'COMPLETED') continue
        if (people.get(booking.userId)?.role !== 'STUDENT') continue
        const course = courses.get(booking.courseId)
        const day = pastSlots.get(booking.slotId)
        if (recentSlots.has(booking.slotId) && (booking.attendance === 'ABSENT' || booking.attendance === 'PRESENT')) {
            last30Days.attendanceRecorded++
            if (booking.attendance === 'ABSENT') last30Days.absences++
        }
        reservations++
        if (course) course.bookings++
        if (!day) continue
        day.reserved++
        if (booking.attendance === 'PRESENT')
            attendance.set(booking.userId, (attendance.get(booking.userId) ?? 0) + 1)

        const teacherId = booking.teacherId
        if (!teacherId || people.get(teacherId)?.role !== 'TEACHER' || !course) continue
        const teacherCourses = teaching.get(teacherId) ?? new Map<string, Set<string>>()
        const sessions = teacherCourses.get(course.id) ?? new Set<string>()
        sessions.add(booking.slotId)
        teacherCourses.set(course.id, sessions)
        teaching.set(teacherId, teacherCourses)
    }

    const capacity = [...days.values()].reduce((sum, day) => sum + day.seats, 0)
    const reserved = [...days.values()].reduce((sum, day) => sum + day.reserved, 0)
    return {
        students: studentList,
        activeStudents: studentList.filter((student) => activeStudentIds.has(student.id)),
        neverBookedStudents: studentList.filter(({ id }) => activeStudentIds.has(id) && !studentsWithBookings.has(id)),
        expiringStudents: studentList.flatMap((student) => {
            const credits = expiringCredits.get(student.id)
            return credits ? [{ ...student, credits: credits.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt)) }] : []
        }),
        last30Days,
        reservations,
        capacity,
        reserved,
        days: [...days.values()],
        courses: [...courses.values()].map(({ students: enrolledIds, ...course }) => ({
            ...course,
            students: studentList.filter((student) => enrolledIds.has(student.id)),
        })),
        participants: [...attendance]
            .map(([id, count]) => ({ id, name: displayName(people.get(id)!), count }))
            .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'))
            .slice(0, 3),
        teachers: [...teaching]
            .map(([id, assignedCourses]) => {
                const ranked = [...assignedCourses]
                    .map(([courseId, sessions]) => ({ id: courseId, name: courses.get(courseId)!.name, count: sessions.size }))
                    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'))
                return { id, name: displayName(people.get(id)!), courses: ranked.filter((course) => course.count === ranked[0].count) }
            })
            .sort((a, b) => a.name.localeCompare(b.name, 'fr')),
    }
}

export type AdminInsights = ReturnType<typeof buildAdminInsights>
