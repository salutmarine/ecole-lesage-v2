import catalogue from '../../data/lesage/catalogue.json'
import localDemo from '../../data/lesage/local-demo.json'
import type { StudentNote } from '../../lib/student-notes'

export type Person = {
    id: string
    firstName: string
    lastName: string
    email: string
    phone: string | null
    language: string
    role: 'STUDENT' | 'TEACHER' | 'ADMIN'
}
export type Course = {
    wooProductId?: number | null
    sessionsCount?: number
    validityMonths?: number
    id: string
    name: string
    level: NonNullable<Slot['level']>
    durationMinutes: number
    totalDurationMinutes: number
    capacity: number
    reminderDays: number | null
    cancellationHours: number
    defaultTeacherId: string | null
    minGapHours: number
    bookingDelayHours: number
}
export const sourceCatalogue = catalogue
export const STORAGE_KEY = `lesage-pages-demo-v6-${localDemo.snapshotId}`
export type Slot = {
    title?: string | null
    hiddenFromStudents?: boolean
    teacherIds?: string[]
    id: string
    courseId: string | null
    course: string
    level?: 'INITIATION' | 'PERFECTIONNEMENT' | 'SPECIALISATION'
    teacher: string
    startsAt: string
    endsAt: string
    cancellationHours: number
    capacity: number
    reserved: number
    blocked: boolean
}
export type Booking = {
    teacherId?: string | null
    id: string
    slotId: string
    entitlementId: string
    course: string
    date: string
    endsAt: string
    teacher: string | null
    status: string
    cancellationHours: number
    attendance: string
}
export type Entitlement = {
    userId?: string
    id: string
    courseId: string
    course: string
    total: number
    remaining: number
    bookingDelayHours: number
    expiresAt: string
    purchaseDate: string
    status: string
}
export type State = {
    version: 6
    snapshotId?: string
    demoStudentId?: string
    demoTeacherId?: string
    blockouts?: { id: string; startsAt: string; endsAt: string; reason: string | null }[]
    slots: Slot[]
    entitlements: Entitlement[]
    bookings: Booking[]
    courses?: Course[]
    people?: Person[]
    studentNotes?: (StudentNote & { studentId: string })[]
}
export function createState(now = new Date(), withDemoBookings = true): State {
    const courses = [
        catalogue.find((c) => c.name === 'DECOUVERTE AIGUILLE : CŒUR BAROQUE')!,
        catalogue.find((c) => c.name === 'HAUTE COUTURE')!,
        catalogue.find((c) => c.name === 'BRODERIE AU RUBAN : NIVEAU 2')!,
    ]
    const entitlements: Entitlement[] = courses.map((c, i) => ({
        id: `credit-${i}`,
        courseId: `course-${i}`,
        course: c.name,
        total: 8,
        remaining: 8,
        bookingDelayHours: 0,
        purchaseDate: new Date(now.getFullYear(), now.getMonth() - 1, 1).toISOString(),
        expiresAt: new Date(now.getFullYear() + 1, now.getMonth() + 4, 1).toISOString(),
        status: 'ACTIVE',
    }))
    const demoStudents: Person[] = [
        ['alice-moreau', 'Alice', 'Moreau'],
        ['ines-laurent', 'Inès', 'Laurent'],
        ['clara-robert', 'Clara', 'Robert'],
        ['juliette-bernard', 'Juliette', 'Bernard'],
        ['lea-petit', 'Léa', 'Petit'],
        ['emma-dubois', 'Emma', 'Dubois'],
    ].map(([id, firstName, lastName]) => ({
        id,
        firstName,
        lastName,
        email: `${firstName.toLowerCase()}.${lastName.toLowerCase()}@example.test`,
        phone: null,
        language: 'fr',
        role: 'STUDENT' as const,
    }))
    const people: Person[] = [
        {
            id: 'student-demo',
            firstName: 'Louis',
            lastName: 'Dubois',
            email: 'louis.dubois@example.test',
            phone: null,
            language: 'fr',
            role: 'STUDENT',
        },
        ...demoStudents,
        {
            id: 'teacher-louise',
            firstName: 'Louise',
            lastName: 'Bernard',
            email: 'louise@example.test',
            phone: null,
            language: 'fr',
            role: 'TEACHER',
        },
        {
            id: 'teacher-camille',
            firstName: 'Camille',
            lastName: 'Martin',
            email: 'camille@example.test',
            phone: null,
            language: 'fr',
            role: 'TEACHER',
        },
    ]
    const slots: Slot[] = []
    for (let day = 1; day <= 190; day++) {
        const date = new Date(now.getFullYear(), now.getMonth(), day, 9, 30)
        if ([0, 6].includes(date.getDay())) continue
        for (let half = 0; half < 2; half++) {
            const i = (day + half) % courses.length
            const start = new Date(date)
            if (half) start.setHours(14, 0, 0, 0)
            slots.push({
                id: `slot-${day}-${half}`,
                courseId: `course-${i}`,
                course: courses[i].name,
                level: courses[i].level as Slot['level'],
                teacher: half ? 'Camille Martin' : 'Louise Bernard',
                startsAt: start.toISOString(),
                endsAt: new Date(start.getTime() + 3 * 3600000).toISOString(),
                cancellationHours: 48,
                capacity: 6,
                reserved: 0,
                blocked: false,
            })
        }
    }
    const bookings: Booking[] = []
    if (withDemoBookings) {
        for (const student of demoStudents) {
            courses.forEach((course, index) => {
                entitlements.push({
                    userId: student.id,
                    id: `credit-${student.id}-${index}`,
                    courseId: `course-${index}`,
                    course: course.name,
                    total: 200,
                    remaining: 200,
                    bookingDelayHours: 0,
                    purchaseDate: new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString(),
                    expiresAt: new Date(now.getFullYear() + 2, now.getMonth(), 1).toISOString(),
                    status: 'ACTIVE',
                })
            })
        }
        const occupancy = [0, 4, 3, 6]
        slots.forEach((slot, index) => {
            slot.reserved = occupancy[index % occupancy.length]
        })
        const ribbonSlot = slots.find((slot) => {
            const date = new Date(slot.startsAt)
            return date > now && date.getDay() === 1 && date.getDate() === 21
        })
        if (ribbonSlot) {
            const ribbonCourse = courses[2]
            ribbonSlot.courseId = 'course-2'
            ribbonSlot.course = ribbonCourse.name
            ribbonSlot.level = ribbonCourse.level as Slot['level']
            ribbonSlot.reserved = ribbonSlot.capacity
        }
        const heartSlot = slots.find(
            (slot) => slot.course === 'DECOUVERTE AIGUILLE : CŒUR BAROQUE' && new Date(slot.startsAt) > now,
        )
        const coutureSlot = slots.find((slot) => {
            const date = new Date(slot.startsAt)
            return slot.course === 'HAUTE COUTURE' && date.getMonth() === now.getMonth() && date.getDate() === 10
        })
        if (heartSlot) {
            const entitlement = entitlements[0]
            bookings.push({
                id: `booking-demo-${heartSlot.id}`,
                slotId: heartSlot.id,
                entitlementId: entitlement.id,
                course: heartSlot.course,
                date: heartSlot.startsAt,
                endsAt: heartSlot.endsAt,
                teacher: heartSlot.teacher,
                status: 'BOOKED',
                cancellationHours: heartSlot.cancellationHours,
                attendance: 'UNMARKED',
            })
            heartSlot.reserved = Math.max(1, Math.min(heartSlot.reserved, heartSlot.capacity - 1))
        }
        if (coutureSlot) coutureSlot.reserved = coutureSlot.capacity
        slots.forEach((slot, slotIndex) => {
            const existing = bookings.filter((booking) => booking.slotId === slot.id).length
            for (let seat = existing; seat < slot.reserved; seat++) {
                const student = demoStudents[(slotIndex + seat) % demoStudents.length]
                const entitlement = entitlements.find(
                    (item) => item.userId === student.id && item.courseId === slot.courseId,
                )!
                bookings.push({
                    id: `booking-${slot.id}-${student.id}`,
                    slotId: slot.id,
                    entitlementId: entitlement.id,
                    course: slot.course,
                    date: slot.startsAt,
                    endsAt: slot.endsAt,
                    teacher: slot.teacher,
                    status: new Date(slot.endsAt) < now ? 'COMPLETED' : 'BOOKED',
                    cancellationHours: slot.cancellationHours,
                    attendance: 'UNMARKED',
                })
            }
        })
    }
    if (withDemoBookings) {
        const teachers = people.filter((person) => person.role === 'TEACHER')
        slots.forEach((slot, index) => {
            // Teachers are assigned to enrolled students; keep some sessions unassigned.
            slot.teacher = ''
            const teacher = index % 5 === 0 ? undefined : teachers[index % teachers.length]
            bookings
                .filter((booking) => booking.slotId === slot.id)
                .forEach((booking) => {
                    booking.teacherId = teacher?.id ?? null
                    booking.teacher = teacher ? `${teacher.firstName} ${teacher.lastName}` : null
                    if (booking.status === 'COMPLETED' && teacher) booking.attendance = 'PRESENT'
                })
        })
    }
    return { version: 6, entitlements, slots, bookings, people }
}
export function initialState(): State {
    return structuredClone(localDemo) as State
}
export function demoStudentId(state: State) {
    return state.demoStudentId ?? 'student-demo'
}
let current: State | undefined
export function loadState(): State {
    if (current) return current
    try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) {
            const parsed = JSON.parse(raw) as State
            if (
                parsed.version === 6 &&
                Array.isArray(parsed.slots) &&
                Array.isArray(parsed.entitlements) &&
                Array.isArray(parsed.bookings)
            )
                current = parsed
        }
    } catch {
        /* Browsers may disable persistence. The demo still works in memory. */
    }
    return (current ??= initialState())
}
export function saveState(state: State) {
    current = state
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
        /* In-memory fallback. */
    }
}
export function resetState() {
    const state = initialState()
    saveState(state)
    return state
}
export function remaining(state: State) {
    return state.entitlements.map((e) => ({
        ...e,
        remaining: e.total - state.bookings.filter((b) => b.entitlementId === e.id && b.status !== 'CANCELLED').length,
    }))
}
export function validateSlot(state: State, entitlementId: string, slotId: string, excluding?: string) {
    const slot = state.slots.find((s) => s.id === slotId)
    const credit = remaining(state).find((e) => e.id === entitlementId)
    if (!slot || !credit) throw Error('Créneau ou crédit introuvable.')
    if (
        state.blockouts?.some(
            (block) =>
                new Date(block.startsAt) < new Date(slot.endsAt) && new Date(block.endsAt) > new Date(slot.startsAt),
        )
    )
        throw Error('Une indisponibilité bloque ce créneau.')
    if (slot.blocked || slot.hiddenFromStudents || new Date(slot.startsAt).getTime() <= Date.now())
        throw Error('Ce créneau est indisponible.')
    const existing = state.bookings.find((booking) => booking.id === excluding)
    if (slot.reserved - (existing?.slotId === slot.id ? 1 : 0) >= slot.capacity) throw Error('Ce créneau est complet.')
    if (credit.remaining + (existing?.entitlementId === credit.id ? 1 : 0) <= 0)
        throw Error('Vous n’avez plus de séances disponibles.')
    if (new Date(slot.startsAt) >= new Date(credit.expiresAt)) throw Error('Ce crédit a expiré.')
    const conflict = state.bookings.some(
        (b) =>
            b.id !== excluding &&
            (state.entitlements.find((e) => e.id === b.entitlementId)?.userId ?? 'student-demo') ===
                (credit.userId ?? 'student-demo') &&
            b.status === 'BOOKED' &&
            new Date(b.date) < new Date(slot.endsAt) &&
            new Date(b.endsAt) > new Date(slot.startsAt),
    )
    if (conflict) throw Error('Vous avez déjà une réservation à cet horaire.')
    return slot
}
export function mutateBooking(
    state: State,
    method: string,
    body: { id?: string; slotId?: string; entitlementId?: string; teacherId?: string | null },
): Booking | { ok: boolean } {
    if (method === 'POST') {
        const slot = validateSlot(state, body.entitlementId ?? '', body.slotId ?? '')
        const booking: Booking = {
            id: crypto.randomUUID(),
            slotId: slot.id,
            entitlementId: body.entitlementId!,
            course: state.entitlements.find((credit) => credit.id === body.entitlementId)!.course,
            date: slot.startsAt,
            endsAt: slot.endsAt,
            teacher: slot.teacher,
            status: 'BOOKED',
            cancellationHours: slot.cancellationHours,
            attendance: 'UNMARKED',
        }
        state.bookings.push(booking)
        slot.reserved++
        return booking
    }
    const booking = state.bookings.find((b) => b.id === body.id)
    if (!booking || booking.status !== 'BOOKED') throw Error('Réservation introuvable ou déjà annulée.')
    if (method === 'PATCH' && body.entitlementId) {
        const oldCredit = state.entitlements.find((item) => item.id === booking.entitlementId)!
        const credit = state.entitlements.find((item) => item.id === body.entitlementId)
        if (!credit || (credit.userId ?? 'student-demo') !== (oldCredit.userId ?? 'student-demo'))
            throw Error('Cours de l’étudiant introuvable.')
        const targetId = body.slotId || booking.slotId
        const target = validateSlot(state, credit.id, targetId, booking.id)
        const teacher = body.teacherId
            ? state.people?.find((person) => person.id === body.teacherId && person.role === 'TEACHER')
            : undefined
        if (body.teacherId && !teacher) throw Error('Professeur inconnu.')
        if (
            teacher &&
            state.slots.some(
                (slot) =>
                    slot.id !== targetId &&
                    new Date(slot.startsAt) < new Date(target.endsAt) &&
                    new Date(slot.endsAt) > new Date(target.startsAt) &&
                    ((slot.teacherIds ?? []).includes(teacher.id) ||
                        slot.teacher === `${teacher.firstName} ${teacher.lastName}` ||
                        state.bookings.some(
                            (item) =>
                                item.slotId === slot.id && item.teacherId === teacher.id && item.status !== 'CANCELLED',
                        )),
            )
        )
            throw Error('Ce professeur a déjà une séance à cet horaire.')

        if (targetId !== booking.slotId) {
            booking.teacherId = null
            state.slots.find((slot) => slot.id === booking.slotId)!.reserved--
            target.reserved++
            Object.assign(booking, {
                slotId: target.id,
                date: target.startsAt,
                endsAt: target.endsAt,
                teacher: target.teacher,
            })
        }
        if (booking.entitlementId !== credit.id) booking.teacherId = null
        booking.entitlementId = credit.id
        booking.course = credit.course
        if (body.teacherId !== undefined) {
            booking.teacherId = body.teacherId
            booking.teacher = teacher ? `${teacher.firstName} ${teacher.lastName.toLocaleUpperCase('fr-FR')}` : null
        }
        return Object.assign(booking, { level: state.courses?.find((course) => course.id === credit.courseId)?.level })
    }
    if (new Date(booking.date).getTime() - Date.now() < booking.cancellationHours * 3600000)
        throw Error('Le délai de modification de 48 h est dépassé.')
    const previous = state.slots.find((s) => s.id === booking.slotId)!
    if (method === 'DELETE') {
        booking.teacherId = null
        booking.status = 'CANCELLED'
        previous.reserved--
        return { ok: true }
    }
    if (method !== 'PATCH') throw Error('Action inconnue.')
    const slot = validateSlot(state, booking.entitlementId, body.slotId ?? '', booking.id)
    previous.reserved--
    slot.reserved++
    Object.assign(booking, {
        slotId: slot.id,
        teacherId: null,
        course: slot.course,
        date: slot.startsAt,
        endsAt: slot.endsAt,
        teacher: slot.teacher,
        attendance: 'UNMARKED',
    })
    return booking
}
// This adapter never sends an HTTP request: existing UI components use browser-local data.
export async function demoFetch(input: string, init?: RequestInit): Promise<Response> {
    try {
        const url = new URL(input, 'https://demo.invalid')
        const state = structuredClone(loadState())
        let result: unknown
        if (url.pathname === '/api/slots') {
            const studentView = typeof window !== 'undefined' && window.location.hash.startsWith('#/student')
            result = (await import('./admin-store'))
                .calendarSlots(state, studentView)
                .filter((s) => s.startsAt.slice(0, 7) === url.searchParams.get('month'))
        } else if (url.pathname === '/api/bookings/available-slots') {
            const booking = state.bookings.find((b) => b.id === url.searchParams.get('bookingId'))
            if (!booking) throw Error('Réservation introuvable.')
            result = state.slots.filter((s) => {
                if (s.id === booking.slotId && !url.searchParams.has('entitlementId')) return false
                try {
                    validateSlot(
                        state,
                        url.searchParams.get('entitlementId') || booking.entitlementId,
                        s.id,
                        booking.id,
                    )
                    return true
                } catch {
                    return false
                }
            })
        } else if (url.pathname === '/api/bookings') {
            result = mutateBooking(state, init?.method ?? '', JSON.parse(String(init?.body ?? '{}')))
            saveState(state)
        } else {
            const { adminRequest } = await import('./admin-store')
            const response = await adminRequest(state, url, init)
            if (response instanceof Response) return response
            result = response
            if (init?.method && init.method !== 'GET') saveState(state)
        }
        const { displayTeacher } = await import('./admin-store')
        return new Response(
            JSON.stringify(result, (key, value) =>
                key === 'teacher' && typeof value === 'string' ? displayTeacher(state, value) : value,
            ),
            { headers: { 'Content-Type': 'application/json' } },
        )
    } catch (error) {
        return Response.json({ error: error instanceof Error ? error.message : 'Erreur' }, { status: 400 })
    }
}
