import { apiFetch } from '@/lib/client-api'
import { formatCourseName } from '@/lib/course-name'
import DatePicker from '@/components/date-picker'
import { useEffect, useState } from 'react'
import SidePanel from '@/components/side-panel'
import StudentNotes from '@/components/student-notes'
import Toast, { ToastMessage } from '@/components/toast'
import BookingActions, { type MovedBooking } from '@/components/booking-actions'
import StudentCredits from './student-credits'
import StudentAttendance from './student-attendance'
import StudentCourseActions from './student-course-actions'
import { courseLevels, type CourseLevel } from '@/lib/course-levels'
import { useRouter } from '@/lib/navigation'
import Link from '@/lib/navigation'
import AgendaExport from './agenda-export'
import { compareRecentBookings } from '@/lib/student-summary'
import { adminSections as sections, type AdminSection } from '@/lib/admin-navigation'
import { TeacherForm, CourseTemplateForm, StudentForm } from './admin-forms'
import { CalendarSlot, MonthCalendar, dateLabel } from '@/components/month-calendar'
type Student = {
    id: string
    name: string
    email: string
    firstName: string
    lastName: string
    phone: string | null
    language: string
    lastBookingAt: string | null
    entitlements: {
        id: string
        courseId: string
        course: string
        total: number
        bookings: { id: string; course: string; startsAt: string; endsAt: string; status: string; attendance: string }[]
        remaining: number
        status: string
        purchaseDate: string
        expiresAt: string
    }[]
}
type Course = {
    id: string
    name: string
    level: CourseLevel
    durationMinutes: number
    totalDurationMinutes: number
    capacity: number
    reminderDays: number | null
    cancellationHours: number
    defaultTeacherId: string | null
    minGapHours: number
    bookingDelayHours: number
}
type Teacher = {
    id: string
    name: string
    firstName: string
    lastName: string
    email: string
    nextSession: { startsAt: string; course: string } | null
    assignedSessions: {
        id: string
        startsAt: string
        endsAt: string
        studentCount: number
        courses: { id: string; name: string; level: CourseLevel }[]
    }[]
}
function teacherSessionLabel(session: Teacher['assignedSessions'][number]) {
    const day = new Date(session.startsAt).toLocaleDateString('fr-FR', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'Europe/Paris',
    })
    const time = (value: string) =>
        new Date(value).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' })
    return `${day.charAt(0).toUpperCase() + day.slice(1)} de ${time(session.startsAt)} à ${time(session.endsAt)} · ${session.studentCount} ${session.studentCount === 1 ? 'étudiant' : 'étudiants'}`
}
function TeacherSessionCourses({ session }: { session: Teacher['assignedSessions'][number] }) {
    return session.courses.length === 0 ? (
        <p className="muted">Aucun cours prévu.</p>
    ) : (
        <>
            {session.courses.map((course) => (
                <div key={course.id} className="slot_student_course_heading">
                    <span className="text_detail">
                        <svg className="planning-arrow" viewBox="0 0 28 18" fill="none" aria-hidden="true">
                            <path d="M0 9h26M18 1l8 8-8 8" stroke="currentColor" strokeWidth="1" />
                        </svg>
                        {formatCourseName(course.name)}
                    </span>
                    <span className="badge" data-level={course.level}>
                        {courseLevels[course.level]}
                    </span>
                </div>
            ))}
        </>
    )
}
function DirectoryHeader({ titleId, title, count, total, itemLabel, addLabel, onAdd }: {
    titleId: string
    title: string
    count: number
    total: number
    itemLabel: string
    addLabel: string
    onAdd: () => void
}) {
    return (
        <header className="directory_header">
            <div>
                <h2 className="view_title" id={titleId}>{title}</h2>
                <p role="status">
                    {count} {itemLabel}{count > 1 && itemLabel !== 'cours' ? 's' : ''}
                    {count !== total && ` sur ${total}`}
                </p>
            </div>
            <button type="button" className="btn btn-medium btn_add" aria-haspopup="dialog" onClick={onAdd}>
                {addLabel}
            </button>
        </header>
    )
}

const studentSortOptions = [
    { field: 'recent', direction: -1, label: 'Réservations récentes' },
    { field: 'recent', direction: 1, label: 'Réservations anciennes' },
    { field: 'lastName', direction: 1, label: 'Nom (A–Z)' },
    { field: 'lastName', direction: -1, label: 'Nom (Z–A)' },
    { field: 'firstName', direction: 1, label: 'Prénom (A–Z)' },
    { field: 'firstName', direction: -1, label: 'Prénom (Z–A)' },
] as const

function nextBooking(student: Student) {
    const now = Date.now()
    return student.entitlements
        .flatMap((entitlement) => entitlement.bookings)
        .filter((booking) => booking.status === 'BOOKED' && new Date(booking.startsAt).getTime() > now)
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0]
}

export default function AdminDashboard({
    section,
    students,
    courses,
    teachers,
}: {
    section: AdminSection
    students: Student[]
    courses: Course[]
    teachers: Teacher[]
}) {
    const [planningCourseId, setPlanningCourseId] = useState('')
    const [planningTeacherId, setPlanningTeacherId] = useState('')
    const normalizeSearch = (value: string) =>
        value
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLocaleLowerCase('fr-FR')
            .trim()
    const [courseLevel, setCourseLevel] = useState<CourseLevel | null>(null)
    const [courseSearch, setCourseSearch] = useState('')
    const courseQuery = normalizeSearch(courseSearch)
    const visibleCourses = courses
        .filter(
            (course) =>
                (courseLevel === null || course.level === courseLevel) && normalizeSearch(course.name).includes(courseQuery),
        )
        .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }))
    const [studentDirectoryQuery, setStudentDirectoryQuery] = useState('')
    const [teacherDirectoryQuery, setTeacherDirectoryQuery] = useState('')
    const [studentSortIndex, setStudentSortIndex] = useState(0)
    const studentSort = studentSortOptions[studentSortIndex]
    const [editingStudent, setEditingStudent] = useState(false)
    const [studentBusy, setStudentBusy] = useState(false)
    const [studentError, setStudentError] = useState('')
    const studentQuery = normalizeSearch(studentDirectoryQuery)
    const teacherQuery = normalizeSearch(teacherDirectoryQuery)
    const visibleStudents = students
        .filter((person) =>
            normalizeSearch(`${person.name} ${person.lastName} ${person.firstName} ${person.email} ${person.phone ?? ''}`)
                .includes(studentQuery),
        )
        .sort((a, b) => {
            if (studentSort.field === 'recent') return -studentSort.direction * compareRecentBookings(a, b)
            return studentSort.direction *
                (a[studentSort.field].localeCompare(b[studentSort.field], 'fr', { sensitivity: 'base' }) ||
                    a.firstName.localeCompare(b.firstName, 'fr'))
        })
    const visibleTeachers = teachers.filter((person) =>
        normalizeSearch(`${person.name} ${person.lastName} ${person.firstName} ${person.email}`).includes(teacherQuery),
    )
    const [toast, setToast] = useState<{ message: string; id: number } | null>(null)
    useEffect(() => {
        if (!toast) return
        const timer = window.setTimeout(() => setToast(null), 2000)
        return () => window.clearTimeout(timer)
    }, [toast])
    const notify = (message: string) => setToast((current) => ({ message, id: (current?.id ?? 0) + 1 }))
    const [addingPerson, setAddingPerson] = useState<'student' | 'teacher' | null>(null)
    const [addingCourse, setAddingCourse] = useState(false)
    const [editingCourse, setEditingCourse] = useState<Course | null>(null)
    const [courseError, setCourseError] = useState('')
    const [courseBusy, setCourseBusy] = useState(false)
    const [creatingSlot, setCreatingSlot] = useState(false)
    const [editingSlot, setEditingSlot] = useState<CalendarSlot | null>(null)
    const [slotError, setSlotError] = useState('')
    const [selectedTeacher, setSelectedTeacher] = useState<Teacher | null>(null)
    const teacherDetails = teachers.find((teacher) => teacher.id === selectedTeacher?.id) ?? selectedTeacher
    const nextTeacherSession = teacherDetails?.assignedSessions
        .filter((session) => new Date(session.endsAt) > new Date())
        .sort((a, b) => new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime())[0]

    const [editingTeacher, setEditingTeacher] = useState(false)
    const [teacherBusy, setTeacherBusy] = useState(false)
    const [teacherError, setTeacherError] = useState('')
    const router = useRouter()
    const [studentSearchOpen, setStudentSearchOpen] = useState(false)
    const [studentSearch, setStudentSearch] = useState('')
    const [bookingError, setBookingError] = useState('')
    const [refresh, setRefresh] = useState(0),
        [selected, setSelected] = useState<CalendarSlot | null>(null),
        [message, setMessage] = useState(''),
        [busy, setBusy] = useState(false),
        [student, setStudent] = useState<Student | null>(null)
    const nextStudentSession = student && nextBooking(student)
    const [start, setStart] = useState(''),
        [capacity, setCapacity] = useState(12)
    const [durationMinutes, setDurationMinutes] = useState(180)
    const [slotTitle, setSlotTitle] = useState('')
    const [hiddenFromStudents, setHiddenFromStudents] = useState(false)
    const [teacherIds, setTeacherIds] = useState<string[]>([])
    const [repeatUnit, setRepeatUnit] = useState('')
    const [repeatInterval, setRepeatInterval] = useState(1)
    const [repeatUntil, setRepeatUntil] = useState('')
    function openCreateSlot(date?: string) {
        setEditingSlot(null)
        setRepeatUnit('')
        setRepeatInterval(1)
        setRepeatUntil('')
        setSelected(null)
        setStart(date ? `${date}T09:00` : '')
        setDurationMinutes(180)
        setTeacherIds([])
        setCapacity(12)
        setSlotTitle('')
        setHiddenFromStudents(false)
        setSlotError('')
        setMessage('')
        setCreatingSlot(true)
    }
    const eligible = selected
        ? students
              .filter((s) => !selected.students?.some((item) => item.id === s.id))
              .flatMap((s) =>
                  s.entitlements
                      .filter(
                          (e) =>
                              e.status === 'ACTIVE' &&
                              e.remaining > 0 &&
                              new Date(e.purchaseDate) <= new Date(selected.startsAt) &&
                              new Date(e.expiresAt) > new Date(selected.startsAt),
                      )
                      .map((e) => ({ student: s, entitlement: e })),
              )
        : []
    const canAdd =
        selected &&
        !selected.blocked &&
        !selected.hiddenFromStudents &&
        selected.reserved < selected.capacity &&
        new Date(selected.startsAt) > new Date()
    const matchingStudents = eligible.filter(({ student }) =>
        normalizeSearch(`${student.name} ${student.email}`).includes(normalizeSearch(studentSearch)),
    )
    async function addStudent(entitlementId: string) {
        const choice = eligible.find((item) => item.entitlement.id === entitlementId)
        if (!selected || !choice || !canAdd || busy) return
        setBusy(true)
        setBookingError('')
        setMessage('')
        try {
            const response = await apiFetch('/api/bookings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    userId: choice.student.id,
                    entitlementId: choice.entitlement.id,
                    slotId: selected.id,
                }),
            })
            const data = await response.json()
            if (!response.ok) throw Error(data.error || 'Ajout impossible.')
            setSelected((current) =>
                current
                    ? {
                          ...current,
                          reserved: current.reserved + 1,
                          students: [
                              ...(current.students ?? []),
                              {
                                  id: choice.student.id,
                                  name: choice.student.name,
                                  email: choice.student.email,
                                  status: 'BOOKED',
                                  bookingId: data.id,
                                  entitlementId: choice.entitlement.id,
                                  course: choice.entitlement.course,
                                  level: courses.find((course) => course.id === choice.entitlement.courseId)?.level,
                              },
                          ],
                      }
                    : current,
            )
            setStudentSearch('')
            setRefresh((n) => n + 1)
            router.refresh()
            notify(`${choice.student.name} a été ajouté au cours.`)
        } catch (error) {
            setBookingError(error instanceof Error ? error.message : 'Ajout impossible.')
        } finally {
            setBusy(false)
        }
    }
    async function create(e: React.FormEvent) {
        e.preventDefault()
        if (busy) return
        setBusy(true)
        setMessage('')
        setSlotError('')
        try {
            const d = new Date(start)
            if (Number.isNaN(d.getTime())) throw Error('Choisissez une date')
            const r = await apiFetch('/api/admin/slots', {
                method: editingSlot ? 'PATCH' : 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    id: editingSlot?.id,
                    courseId: editingSlot?.courseId ?? null,
                    title: slotTitle,
                    hiddenFromStudents,
                    startsAt: d.toISOString(),
                    endsAt: new Date(d.getTime() + durationMinutes * 60000).toISOString(),
                    teacherIds,
                    capacity,
                    recurrence:
                        !editingSlot && repeatUnit
                            ? { unit: repeatUnit, interval: repeatInterval, until: repeatUntil }
                            : undefined,
                }),
            })
            const data = await r.json()
            if (!r.ok) throw Error(data.error)
            setRefresh((n) => n + 1)
            router.refresh()
            router.push('/admin/planning')
            notify(
                editingSlot
                    ? 'Séance modifiée avec succès.'
                    : data.count > 1
                      ? `${data.count} créneaux créés avec succès.`
                      : 'Créneau créé avec succès.',
            )
            setCreatingSlot(false)
            setEditingSlot(null)
        } catch (e) {
            setSlotError(e instanceof Error ? e.message : 'Erreur')
        } finally {
            setBusy(false)
        }
    }
    function updateIndividualBooking(id: string, moved?: MovedBooking) {
        setStudent((current) =>
            current
                ? {
                      ...current,
                      entitlements: current.entitlements.map((entitlement) => {
                          const old = entitlement.bookings.find((booking) => booking.id === id)
                          if (!old) return entitlement
                          return {
                              ...entitlement,
                              remaining:
                                  !moved && old.status === 'BOOKED' ? entitlement.remaining + 1 : entitlement.remaining,
                              bookings: entitlement.bookings.map((booking) =>
                                  booking.id !== id
                                      ? booking
                                      : moved
                                        ? {
                                              ...booking,
                                              course: moved.course,
                                              startsAt: moved.date,
                                              endsAt: moved.endsAt,
                                              attendance: 'UNMARKED',
                                          }
                                        : { ...booking, status: 'CANCELLED' },
                              ),
                          }
                      }),
                  }
                : null,
        )
        setSelected((current) =>
            current && moved?.slotId === current.id
                ? {
                      ...current,
                      students: current.students?.map((item) =>
                          item.bookingId === id
                              ? {
                                    ...item,
                                    course: moved.course,
                                    entitlementId: moved.entitlementId,
                                    level: moved.level,
                                    teacherId: moved.teacherId,
                                    teacher: moved.teacher,
                                }
                              : item,
                      ),
                  }
                : current && current.students?.some((item) => item.bookingId === id)
                  ? {
                        ...current,
                        reserved: Math.max(0, current.reserved - 1),
                        students: current.students.filter((item) => item.bookingId !== id),
                    }
                  : current,
        )
        setRefresh((n) => n + 1)
        router.refresh()
    }
    async function deleteTeacher() {
        if (
            !selectedTeacher ||
            teacherBusy ||
            !confirm(
                `Supprimer ${selectedTeacher.name} ? Ses cours et créneaux seront conservés sans professeur affecté.`,
            )
        )
            return
        setTeacherBusy(true)
        setTeacherError('')
        try {
            const response = await apiFetch('/api/admin/teachers', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: selectedTeacher.id }),
            })
            const data = await response.json()
            if (!response.ok) throw Error(data.error || 'Suppression impossible.')
            setTeacherIds((current) => current.filter((id) => id !== selectedTeacher.id))
            setSelectedTeacher(null)
            router.refresh()
            setRefresh((n) => n + 1)
            notify('Professeur supprimé.')
        } catch (error) {
            setTeacherError(error instanceof Error ? error.message : 'Suppression impossible.')
        } finally {
            setTeacherBusy(false)
        }
    }
    async function deleteStudent() {
        if (
            !student ||
            studentBusy ||
            !confirm(
                `Supprimer ${student.firstName} ${student.lastName.toLocaleUpperCase('fr-FR')}, ses achats et tout son historique de réservations ? Cette suppression concerne uniquement le planning.`,
            )
        )
            return
        setStudentBusy(true)
        setStudentError('')
        try {
            const response = await apiFetch('/api/admin/students', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: student.id }),
            })
            const data = await response.json()
            if (!response.ok) throw Error(data.error || 'Suppression impossible.')
            setStudent(null)
            setRefresh((n) => n + 1)
            router.refresh()
            notify('Étudiant supprimé.')
        } catch (error) {
            setStudentError(error instanceof Error ? error.message : 'Suppression impossible.')
        } finally {
            setStudentBusy(false)
        }
    }
    async function deleteCourse() {
        if (
            !editingCourse ||
            courseBusy ||
            !confirm(
                `Supprimer définitivement le cours « ${formatCourseName(editingCourse.name)} », ses créneaux, les achats et toutes les réservations associés ? Cette action est irréversible.`,
            )
        )
            return
        setCourseBusy(true)
        setCourseError('')
        try {
            const response = await apiFetch('/api/admin/courses', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: editingCourse.id }),
            })
            const data = await response.json()
            if (!response.ok) throw Error(data.error || 'Suppression impossible.')
            setEditingCourse(null)
            setRefresh((n) => n + 1)
            router.refresh()
            notify('Cours supprimé.')
        } catch (error) {
            setCourseError(error instanceof Error ? error.message : 'Suppression impossible.')
        } finally {
            setCourseBusy(false)
        }
    }
    async function remove() {
        if (
            !selected ||
            busy ||
            !confirm(
                'Supprimer cette séance et toutes ses réservations ? Les séances seront recréditées aux étudiants.',
            )
        )
            return
        setSlotError('')
        setBusy(true)
        try {
            const r = await apiFetch('/api/admin/slots', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id: selected.id }),
            })
            const data = await r.json()
            if (!r.ok) throw Error(data.error)
            setSelected(null)
            setRefresh((n) => n + 1)
            router.refresh()
            notify('Séance supprimée.')
        } catch (e) {
            setSlotError(e instanceof Error ? e.message : 'Erreur')
        } finally {
            setBusy(false)
        }
    }
    const slotForm = (
        <form onSubmit={create}>
            <label htmlFor="slot-title">Nom du créneau (facultatif)</label>
            <input
                id="slot-title"
                type="text"
                maxLength={100}
                value={slotTitle}
                onChange={(event) => setSlotTitle(event.target.value)}
            />
            <label className="attendance_checkbox field_spacing">
                <input
                    type="checkbox"
                    checked={hiddenFromStudents}
                    onChange={(event) => setHiddenFromStudents(event.target.checked)}
                />
                Masquer ce créneau aux étudiants
            </label>
            {hiddenFromStudents && <p className="muted">Visible par les professeurs et les administrateurs.</p>}
            <label htmlFor="slot-start">Date et heure de début</label>
            <DatePicker id="slot-start" withTime value={start} onChange={setStart} required />
            {!editingSlot && (
                <>
                    <label className="attendance_checkbox field_spacing">
                        <input
                            type="checkbox"
                            checked={!!repeatUnit}
                            onChange={(event) => setRepeatUnit(event.target.checked ? 'day' : '')}
                        />
                        Répéter ce créneau
                    </label>
                    {repeatUnit && (
                        <>
                            <p className="muted">
                                Chaque occurrence conserve l’heure de début, la durée, la capacité et les professeurs.
                                Maximum : 366 créneaux. En cas de conflit, aucun créneau n’est créé.
                            </p>
                            <div className="slot_recurrence_fields">
                                <div>
                                    <label htmlFor="slot-repeat-interval">Tous les</label>
                                    <input
                                        id="slot-repeat-interval"
                                        type="number"
                                        min="1"
                                        max="365"
                                        step="1"
                                        required
                                        value={repeatInterval}
                                        onChange={(event) => setRepeatInterval(Number(event.target.value))}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="slot-repeat">Unité</label>
                                    <select
                                        id="slot-repeat"
                                        value={repeatUnit}
                                        onChange={(event) => setRepeatUnit(event.target.value)}
                                    >
                                        <option value="day">Jour{repeatInterval > 1 ? 's' : ''}</option>
                                        <option value="week">Semaine{repeatInterval > 1 ? 's' : ''}</option>
                                        <option value="month">Mois</option>
                                    </select>
                                </div>
                            </div>
                            {repeatUnit === 'month' && (
                                <p className="muted">
                                    Si le jour n’existe pas dans un mois, le créneau est placé le dernier jour de ce
                                    mois.
                                </p>
                            )}
                            <label htmlFor="slot-repeat-until">Répéter jusqu’au (inclus)</label>
                            <DatePicker id="slot-repeat-until" value={repeatUntil} onChange={setRepeatUntil} required />
                        </>
                    )}
                </>
            )}
            <label htmlFor="slot-duration">Durée (en heures)</label>
            <input
                id="slot-duration"
                type="number"
                min="0.25"
                max="12"
                step="0.25"
                required
                value={durationMinutes / 60}
                onChange={(e) => setDurationMinutes(Number(e.target.value) * 60)}
            />
            <fieldset className="slot_teacher_choices">
                <legend>Professeurs</legend>
                {teachers.length === 0 && <p className="muted">Aucun professeur disponible.</p>}
                {teachers.map((teacher) => (
                    <label className="attendance_checkbox" key={teacher.id}>
                        <input
                            type="checkbox"
                            checked={teacherIds.includes(teacher.id)}
                            onChange={(event) =>
                                setTeacherIds((current) =>
                                    event.target.checked
                                        ? [...current, teacher.id]
                                        : current.filter((id) => id !== teacher.id),
                                )
                            }
                        />
                        <span>{teacher.name}</span>
                    </label>
                ))}
            </fieldset>
            <label>Capacité d’accueil</label>
            <input
                type="number"
                min="1"
                max="100"
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                required
            />
            <div className="form_actions">
                <button className="btn btn-medium" disabled={busy} type="submit">
                    {editingSlot ? 'Enregistrer les modifications' : 'Créer le créneau'}
                </button>
                {editingSlot && (
                    <button
                        type="button"
                        className="btn btn-medium secondary"
                        disabled={busy}
                        onClick={() => {
                            setEditingSlot(null)
                            setSelected(editingSlot)
                            setSlotError('')
                        }}
                    >
                        Annuler
                    </button>
                )}
            </div>
        </form>
    )
    const activeSection = sections.find((item) => item.id === section)

    return (
        <>
            <div className="admin_toast_region" role="status" aria-live="polite" aria-atomic="true">
                {toast && !student && !selected && <ToastMessage key={toast.id} message={toast.message} />}
            </div>
            <div className="workspace">
                <div className={section === 'planning' ? 'workspace_sidebar' : 'workspace_sidebar admin_directory_sidebar'}>
                    <div className="hero_panel">
                        <div>
                            <div className="section_kicker">Administrateur</div>
                            <h1>{activeSection?.label}</h1>
                            <p>{activeSection?.description}</p>
                        </div>
                    </div>
                    <aside className="sidebar">
                        <nav aria-label="Navigation administrateur">
                            {sections.map((item) => {
                                const showPlanningFilters = item.id === 'planning' && section === item.id

                                return (
                                    <div key={item.id} className={showPlanningFilters ? 'admin_planning_menu' : undefined}>
                                        <Link
                                            className="nav_item admin_section_link"
                                            href={item.href}
                                            prefetch={false}
                                            aria-current={section === item.id ? 'page' : undefined}
                                            aria-controls="admin-content"
                                            onClick={() => setMessage('')}
                                        >
                                            {item.label}
                                        </Link>
                                        {showPlanningFilters && (
                                            <div className="admin_planning_filters">
                                                <label htmlFor="planning-course">Filtrer par cours</label>
                                                <select
                                                    id="planning-course"
                                                    value={planningCourseId}
                                                    onChange={(event) => setPlanningCourseId(event.target.value)}
                                                >
                                                    <option value="">Tous les cours</option>
                                                    {courses.map((course) => (
                                                        <option key={course.id} value={course.id}>
                                                            {formatCourseName(course.name)}
                                                        </option>
                                                    ))}
                                                </select>
                                                <label htmlFor="planning-teacher">Filtrer par professeur</label>
                                                <select
                                                    id="planning-teacher"
                                                    value={planningTeacherId}
                                                    onChange={(event) => setPlanningTeacherId(event.target.value)}
                                                >
                                                    <option value="">Tous les professeurs</option>
                                                    {teachers.map((teacher) => (
                                                        <option key={teacher.id} value={teacher.id}>
                                                            {teacher.name}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>
                                        )}
                                    </div>
                                )
                            })}
                        </nav>
                    </aside>
                </div>
                <div className="content content_surface" id="admin-content">
                    {section === 'planning' && (
                        <div>
                            <div className="planning_schedule">
                                <MonthCalendar
                                    mode="admin"
                                    onCreateSlot={openCreateSlot}
                                    courseId={planningCourseId}
                                    teacherId={planningTeacherId}
                                    refresh={refresh}
                                    onSelect={(slot) => {
                                        setSelected(slot)
                                        setSlotError('')
                                        setStudentSearchOpen(false)
                                        setStudentSearch('')
                                        setBookingError('')
                                    }}
                                />
                            </div>
                            <AgendaExport />
                        </div>
                    )}
                    {section === 'students' && (
                        <section aria-labelledby="student-directory-title">
                            <DirectoryHeader
                                titleId="student-directory-title"
                                title="Liste des étudiants"
                                count={visibleStudents.length}
                                total={students.length}
                                itemLabel="étudiant"
                                addLabel="Ajouter un étudiant"
                                onAdd={() => setAddingPerson('student')}
                            />
                            {students.length > 0 && (
                                <div className="directory_filters">
                                    <label>
                                        Rechercher un étudiant
                                        <input
                                            type="search"
                                            value={studentDirectoryQuery}
                                            onChange={(event) => setStudentDirectoryQuery(event.target.value)}
                                        />
                                    </label>
                                    <label>
                                        Trier par
                                        <select
                                            value={studentSortIndex}
                                            onChange={(event) => setStudentSortIndex(Number(event.target.value))}
                                        >
                                            {studentSortOptions.map(({ label }, index) => (
                                                <option key={label} value={index}>{label}</option>
                                            ))}
                                        </select>
                                    </label>
                                </div>
                            )}
                            {visibleStudents.length ? (
                                <ul className="directory_list">
                                    {visibleStudents.map((person) => {
                                        const session = nextBooking(person)
                                        return (
                                            <li key={person.id}>
                                                <button
                                                    type="button"
                                                    className="directory_row people_directory_row"
                                                    aria-haspopup="dialog"
                                                    onClick={() => {
                                                        setStudent(person)
                                                        setEditingStudent(false)
                                                        setStudentError('')
                                                    }}
                                                >
                                                    <span className="people_directory_details">
                                                        <strong>{person.lastName.toLocaleUpperCase('fr-FR')} {person.firstName}</strong>
                                                        <span>{person.email}</span>
                                                        {person.phone && <span>{person.phone}</span>}
                                                    </span>
                                                    <span className="people_directory_details">
                                                        {session ? (
                                                            <>
                                                                <span>{dateLabel(session.startsAt)}</span>
                                                                <span>{formatCourseName(session.course)}</span>
                                                            </>
                                                        ) : 'Aucune séance à venir'}
                                                    </span>
                                                    <span className="directory_arrow" aria-hidden="true">›</span>
                                                </button>
                                            </li>
                                        )
                                    })}
                                </ul>
                            ) : (
                                <p className="directory_empty">
                                    {students.length ? 'Aucun étudiant ne correspond à la recherche.' : 'Aucun étudiant enregistré.'}
                                </p>
                            )}
                        </section>
                    )}
                    {section === 'teachers' && (
                        <section aria-labelledby="teacher-directory-title">
                            <DirectoryHeader
                                titleId="teacher-directory-title"
                                title="Liste des professeurs"
                                count={visibleTeachers.length}
                                total={teachers.length}
                                itemLabel="professeur"
                                addLabel="Ajouter un professeur"
                                onAdd={() => setAddingPerson('teacher')}
                            />
                            {teachers.length > 0 && (
                                <div className="directory_filters">
                                    <label>
                                        Rechercher un professeur
                                        <input
                                            type="search"
                                            value={teacherDirectoryQuery}
                                            onChange={(event) => setTeacherDirectoryQuery(event.target.value)}
                                        />
                                    </label>
                                </div>
                            )}
                            {visibleTeachers.length ? (
                                <ul className="directory_list">
                                    {visibleTeachers.map((person) => (
                                        <li key={person.id}>
                                            <button
                                                type="button"
                                                className="directory_row people_directory_row"
                                                aria-haspopup="dialog"
                                                onClick={() => {
                                                    setSelectedTeacher(person)
                                                    setEditingTeacher(false)
                                                    setTeacherError('')
                                                }}
                                            >
                                                <span className="people_directory_details">
                                                    <strong>{person.name}</strong>
                                                    <span>{person.email}</span>
                                                </span>
                                                <span className="directory_arrow" aria-hidden="true">›</span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="directory_empty">
                                    {teachers.length ? 'Aucun professeur ne correspond à la recherche.' : 'Aucun professeur enregistré.'}
                                </p>
                            )}
                        </section>
                    )}
                    {section === 'settings' && (
                        <section aria-labelledby="course-catalog-title">
                            <DirectoryHeader
                                titleId="course-catalog-title"
                                title="Liste des cours"
                                count={visibleCourses.length}
                                total={courses.length}
                                itemLabel="cours"
                                addLabel="Ajouter un cours"
                                onAdd={() => setAddingCourse(true)}
                            />
                            {courses.length > 0 && (
                                <div className="directory_filters">
                                    <label>
                                        Rechercher un cours
                                        <input
                                            type="search"
                                            value={courseSearch}
                                            onChange={(event) => setCourseSearch(event.target.value)}
                                        />
                                    </label>
                                    <label>
                                        Niveau
                                        <select
                                            value={courseLevel ?? ''}
                                            onChange={(event) =>
                                                setCourseLevel((event.target.value || null) as CourseLevel | null)
                                            }
                                        >
                                            <option value="">Tous les niveaux</option>
                                            {Object.entries(courseLevels).map(([value, label]) => (
                                                <option key={value} value={value}>
                                                    {label}
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                </div>
                            )}
                            {visibleCourses.length ? (
                                <ul className="directory_list">
                                    {visibleCourses.map((course) => (
                                        <li key={course.id}>
                                            <button
                                                type="button"
                                                className="directory_row course_catalog_row"
                                                aria-haspopup="dialog"
                                                onClick={() => {
                                                    setEditingCourse(course)
                                                    setCourseError('')
                                                    setMessage('')
                                                }}
                                            >
                                                <strong>{formatCourseName(course.name)}</strong>
                                                <span className="badge" data-tone="catalogue" data-level={course.level}>
                                                    {courseLevels[course.level]}
                                                </span>
                                                <span className="course_catalog_duration">
                                                    {(course.durationMinutes / 60).toLocaleString('fr-FR')} h / séance
                                                    {' · '}
                                                    {(course.totalDurationMinutes / 60).toLocaleString('fr-FR')} h au total
                                                </span>
                                                <span className="directory_arrow" aria-hidden="true">
                                                    ›
                                                </span>
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            ) : (
                                <p className="directory_empty">
                                    {courses.length === 0
                                        ? 'Aucun cours enregistré.'
                                        : 'Aucun cours ne correspond à la recherche.'}
                                </p>
                            )}
                        </section>
                    )}
                    {message && <Toast message={message} variant="error" />}
                </div>
            </div>
            {addingPerson && (
                <SidePanel
                    titleId="admin-add-person-title"
                    busy={addingPerson === 'student' ? studentBusy : teacherBusy}
                    onClose={() => setAddingPerson(null)}
                >
                    <h2 id="admin-add-person-title">
                        {addingPerson === 'student' ? 'Ajouter un étudiant' : 'Ajouter un professeur'}
                    </h2>
                    {addingPerson === 'student' ? (
                        <StudentForm
                            onNotify={notify}
                            onBusyChange={setStudentBusy}
                            onCancel={() => setAddingPerson(null)}
                            onSaved={() => {
                                setStudentDirectoryQuery('')
                                setAddingPerson(null)
                            }}
                        />
                    ) : (
                        <TeacherForm
                            onNotify={notify}
                            onBusyChange={setTeacherBusy}
                            onCancel={() => setAddingPerson(null)}
                            onSaved={() => {
                                setTeacherDirectoryQuery('')
                                setAddingPerson(null)
                            }}
                        />
                    )}
                </SidePanel>
            )}
            {selectedTeacher && (
                <SidePanel titleId="admin-teacher-title" busy={teacherBusy} onClose={() => setSelectedTeacher(null)}>
                    <span className="section_kicker">
                        {editingTeacher ? 'Modifier un professeur' : 'Fiche professeur'}
                    </span>
                    <h2 id="admin-teacher-title">{selectedTeacher.name}</h2>
                    {editingTeacher ? (
                        <TeacherForm
                            teacher={selectedTeacher}
                            onNotify={notify}
                            onBusyChange={setTeacherBusy}
                            onSaved={() => {
                                setSelectedTeacher(null)
                                setRefresh((n) => n + 1)
                            }}
                            onCancel={() => setEditingTeacher(false)}
                        />
                    ) : (
                        <>
                            <dl className="admin_settings">
                                <div>
                                    <dt>Email</dt>
                                    <dd>{selectedTeacher.email}</dd>
                                </div>
                            </dl>
                            {teacherDetails && (
                                <>
                                    <div className="profile_next_session">
                                        <span className="section_kicker">Prochaine séance attribuée</span>
                                        {nextTeacherSession ? (
                                            <>
                                                <strong>{teacherSessionLabel(nextTeacherSession)}</strong>
                                                <TeacherSessionCourses session={nextTeacherSession} />
                                            </>
                                        ) : (
                                            <p className="muted">Aucune séance à venir planifiée.</p>
                                        )}
                                    </div>
                                    {(['upcoming', 'past'] as const).map((period) => {
                                        const sessions = teacherDetails.assignedSessions
                                            .filter((session) =>
                                                period === 'upcoming'
                                                    ? new Date(session.endsAt) > new Date()
                                                    : new Date(session.endsAt) <= new Date(),
                                            )
                                            .sort((a, b) =>
                                                period === 'upcoming'
                                                    ? new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
                                                    : new Date(b.startsAt).getTime() - new Date(a.startsAt).getTime(),
                                            )
                                        return (
                                            <div key={period} className="profile_assignments">
                                                <h3>{period === 'upcoming' ? 'Séances à venir' : 'Séances passées'}</h3>
                                                {sessions.length === 0 ? (
                                                    <p className="muted">
                                                        {period === 'upcoming'
                                                            ? 'Aucune séance à venir.'
                                                            : 'Aucune séance passée.'}
                                                    </p>
                                                ) : (
                                                    <ul className="profile_assigned_courses">
                                                        {sessions.map((session) => (
                                                            <li key={session.id}>
                                                                <strong>{teacherSessionLabel(session)}</strong>
                                                                <TeacherSessionCourses session={session} />
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </div>
                                        )
                                    })}
                                </>
                            )}
                            <button
                                type="button"
                                className="btn btn-medium"
                                disabled={teacherBusy}
                                onClick={() => setEditingTeacher(true)}
                            >
                                Modifier le professeur
                            </button>
                            <hr className="subtle_rule" />
                            <button
                                type="button"
                                className="btn btn-medium danger"
                                disabled={teacherBusy}
                                onClick={deleteTeacher}
                            >
                                Supprimer le professeur
                            </button>
                        </>
                    )}
                    {teacherError && (
                        <p className="error" role="alert">
                            {teacherError}
                        </p>
                    )}
                </SidePanel>
            )}
            {student && (
                <SidePanel titleId="admin-student-title" busy={studentBusy} onClose={() => setStudent(null)}>
                    <span className="section_kicker">{editingStudent ? 'Modifier un étudiant' : 'Fiche étudiant'}</span>
                    <h2 id="admin-student-title">
                        {student.firstName} {student.lastName.toLocaleUpperCase('fr-FR')}
                    </h2>
                    {editingStudent ? (
                        <StudentForm
                            student={student}
                            onBusyChange={setStudentBusy}
                            onNotify={notify}
                            onSaved={() => setStudent(null)}
                            onCancel={() => setEditingStudent(false)}
                        />
                    ) : (
                        <div>
                            <dl className="admin_settings">
                                <div>
                                    <dt>Email</dt>
                                    <dd>{student.email}</dd>
                                </div>
                                <div>
                                    <dt>Téléphone</dt>
                                    <dd>{student.phone || 'Non renseigné'}</dd>
                                </div>
                                <div>
                                    <dt>Langue</dt>
                                    <dd>
                                        {(
                                            { fr: 'Français (fr)', en: 'Anglais (en)', ja: 'Japonais (ja)' } as Record<
                                                string,
                                                string
                                            >
                                        )[student.language] ?? student.language}
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    )}
                    <div className="admin_toast_region" role="status" aria-live="polite" aria-atomic="true">
                        {toast && <ToastMessage key={toast.id} message={toast.message} />}
                    </div>
                    {!editingStudent && (
                        <StudentAttendance
                            key={student.id}
                            studentId={student.id}
                            bookings={student.entitlements.flatMap((entitlement) => entitlement.bookings)}
                        />
                    )}
                    {!editingStudent && (
                        <div className="profile_assignments">
                            <h3>Ses cours et séances</h3>
                            <div className="profile_next_session">
                                <span className="section_kicker">Prochaine séance réservée</span>
                                {nextStudentSession ? (
                                    <>
                                        <strong>{dateLabel(nextStudentSession.startsAt)}</strong>
                                        <span>{formatCourseName(nextStudentSession.course)}</span>
                                    </>
                                ) : (
                                    <p className="muted">Aucune séance à venir réservée.</p>
                                )}
                            </div>
                            {student.entitlements.length === 0 && (
                                <p className="muted">Aucun cours attribué. Ajoutez son premier cours pour commencer.</p>
                            )}
                            <ul className="profile_assigned_courses">
                                {student.entitlements
                                    .slice()
                                    .sort(
                                        (a, b) =>
                                            Number(a.remaining <= 0) - Number(b.remaining <= 0) ||
                                            new Date(a.expiresAt).getTime() - new Date(b.expiresAt).getTime(),
                                    )
                                    .map((e) => (
                                        <li key={e.id}>
                                            <details className="student_purchase">
                                                <summary className="student_purchase_heading">
                                                    <strong>{formatCourseName(e.course)}</strong>
                                                    <span
                                                        className="badge"
                                                        data-level={courses.find((course) => course.id === e.courseId)?.level ?? 'INITIATION'}
                                                    >
                                                        {
                                                            courseLevels[
                                                                courses.find((course) => course.id === e.courseId)
                                                                    ?.level ?? 'INITIATION'
                                                            ]
                                                        }
                                                    </span>
                                                    <span
                                                        className="badge"
                                                        data-tone={
                                                            e.status !== 'SUSPENDED' &&
                                                            new Date(e.expiresAt) > new Date() &&
                                                            e.remaining <= 0
                                                                ? 'exhausted'
                                                                : undefined
                                                        }
                                                    >
                                                        {e.status === 'SUSPENDED'
                                                            ? 'Suspendu'
                                                            : new Date(e.expiresAt) <= new Date()
                                                              ? 'Expiré'
                                                              : e.remaining <= 0
                                                                ? 'Épuisé'
                                                                : 'Actif'}
                                                    </span>
                                                </summary>
                                                {!editingStudent && (
                                                    <StudentCourseActions
                                                        userId={student.id}
                                                        entitlement={e}
                                                        busy={studentBusy}
                                                        onBusyChange={setStudentBusy}
                                                        onNotify={notify}
                                                        onUpdated={(updated) => {
                                                            setStudent((current) =>
                                                                current
                                                                    ? {
                                                                          ...current,
                                                                          entitlements: current.entitlements.map(
                                                                              (item) =>
                                                                                  item.id === updated.id
                                                                                      ? updated
                                                                                      : item,
                                                                          ),
                                                                      }
                                                                    : null,
                                                            )
                                                            setRefresh((value) => value + 1)
                                                            router.refresh()
                                                        }}
                                                        onDeleted={(id) => {
                                                            setStudent((current) =>
                                                                current
                                                                    ? {
                                                                          ...current,
                                                                          entitlements: current.entitlements.filter(
                                                                              (item) => item.id !== id,
                                                                          ),
                                                                      }
                                                                    : null,
                                                            )
                                                            setRefresh((value) => value + 1)
                                                            router.refresh()
                                                        }}
                                                    />
                                                )}
                                                <dl className="admin_settings">
                                                    <div>
                                                        <dt>Date d’attribution</dt>
                                                        <dd>{new Date(e.purchaseDate).toLocaleDateString('fr-FR')}</dd>
                                                    </div>
                                                    <div>
                                                        <dt>Valable jusqu’au</dt>
                                                        <dd>{new Date(e.expiresAt).toLocaleDateString('fr-FR')}</dd>
                                                    </div>
                                                    <div>
                                                        <dt>Séances restantes</dt>
                                                        <dd>
                                                            {Math.max(0, e.remaining)} sur {e.total}
                                                        </dd>
                                                    </div>
                                                </dl>
                                                {(['upcoming', 'past'] as const).map((period) => {
                                                    const bookings = e.bookings
                                                        .filter((booking) =>
                                                            period === 'upcoming'
                                                                ? new Date(booking.endsAt) > new Date()
                                                                : new Date(booking.endsAt) <= new Date(),
                                                        )
                                                        .sort((a, b) =>
                                                            period === 'upcoming'
                                                                ? new Date(a.startsAt).getTime() -
                                                                  new Date(b.startsAt).getTime()
                                                                : new Date(b.startsAt).getTime() -
                                                                  new Date(a.startsAt).getTime(),
                                                        )
                                                    if (period === 'past' && bookings.length === 0) return null
                                                    return (
                                                        <section key={period} className="student_history_details">
                                                            <h4>
                                                                {period === 'upcoming'
                                                                    ? 'Séances à venir'
                                                                    : 'Séances passées'}
                                                            </h4>
                                                            {bookings.length === 0 ? (
                                                                <p className="muted">
                                                                    {period === 'upcoming'
                                                                        ? 'Aucune séance à venir.'
                                                                        : 'Aucune séance passée.'}
                                                                </p>
                                                            ) : (
                                                                <ul className="student_booking_history">
                                                                    {bookings.map((booking) => (
                                                                        <li key={booking.id}>
                                                                            {period === 'upcoming' ? (
                                                                                <strong>
                                                                                    {new Date(
                                                                                        booking.startsAt,
                                                                                    ).toLocaleDateString('fr-FR', {
                                                                                        weekday: 'long',
                                                                                        day: 'numeric',
                                                                                        month: 'long',
                                                                                        year: 'numeric',
                                                                                        timeZone: 'Europe/Paris',
                                                                                    })}{' '}
                                                                                    de{' '}
                                                                                    {new Date(
                                                                                        booking.startsAt,
                                                                                    ).toLocaleTimeString('fr-FR', {
                                                                                        hour: '2-digit',
                                                                                        minute: '2-digit',
                                                                                        timeZone: 'Europe/Paris',
                                                                                    })}{' '}
                                                                                    à{' '}
                                                                                    {new Date(
                                                                                        booking.endsAt,
                                                                                    ).toLocaleTimeString('fr-FR', {
                                                                                        hour: '2-digit',
                                                                                        minute: '2-digit',
                                                                                        timeZone: 'Europe/Paris',
                                                                                    })}
                                                                                </strong>
                                                                            ) : (
                                                                                <>
                                                                                    <strong>
                                                                                        {dateLabel(booking.startsAt)}
                                                                                    </strong>{' '}
                                                                                    ·{' '}
                                                                                    {formatCourseName(booking.course)}
                                                                                </>
                                                                            )}
                                                                            {(booking.status === 'CANCELLED' ||
                                                                                booking.attendance === 'PRESENT' ||
                                                                                booking.attendance === 'ABSENT' ||
                                                                                booking.status === 'COMPLETED' ||
                                                                                new Date(booking.endsAt) <=
                                                                                    new Date()) && (
                                                                                <span className="muted">
                                                                                    {' '}
                                                                                    ·{' '}
                                                                                    {booking.status === 'CANCELLED'
                                                                                        ? 'Annulée'
                                                                                        : booking.attendance ===
                                                                                            'PRESENT'
                                                                                          ? 'Présent'
                                                                                          : booking.attendance ===
                                                                                              'ABSENT'
                                                                                            ? 'Absent'
                                                                                            : booking.status ===
                                                                                                'COMPLETED'
                                                                                              ? 'Terminée'
                                                                                              : new Date(
                                                                                                      booking.endsAt,
                                                                                                  ) < new Date()
                                                                                                ? 'Passée · Présence non renseignée'
                                                                                                : ''}
                                                                                </span>
                                                                            )}
                                                                            {booking.status === 'BOOKED' && (
                                                                                <BookingActions
                                                                                    compact
                                                                                    bookingId={booking.id}
                                                                                    busy={studentBusy}
                                                                                    onBusyChange={setStudentBusy}
                                                                                    onNotify={notify}
                                                                                    onMoved={(moved) =>
                                                                                        updateIndividualBooking(
                                                                                            booking.id,
                                                                                            moved,
                                                                                        )
                                                                                    }
                                                                                    onCancelled={() =>
                                                                                        updateIndividualBooking(
                                                                                            booking.id,
                                                                                        )
                                                                                    }
                                                                                />
                                                                            )}
                                                                        </li>
                                                                    ))}
                                                                </ul>
                                                            )}
                                                        </section>
                                                    )
                                                })}
                                            </details>
                                        </li>
                                    ))}
                            </ul>
                            {!editingStudent && (
                                <StudentCredits
                                    key={student.id}
                                    userId={student.id}
                                    courses={courses}
                                    entitlements={student.entitlements}
                                    busy={studentBusy}
                                    onBusyChange={setStudentBusy}
                                    onNotify={notify}
                                    onUpdated={(entitlement) => {
                                        setStudent((current) =>
                                            current
                                                ? {
                                                      ...current,
                                                      entitlements: current.entitlements.some(
                                                          (e) => e.id === entitlement.id,
                                                      )
                                                          ? current.entitlements.map((e) =>
                                                                e.id === entitlement.id ? entitlement : e,
                                                            )
                                                          : [entitlement, ...current.entitlements],
                                                  }
                                                : null,
                                        )
                                        router.refresh()
                                    }}
                                />
                            )}
                        </div>
                    )}
                    {!editingStudent && (
                        <>
                            <button
                                type="button"
                                className="btn btn-medium"
                                disabled={studentBusy}
                                onClick={() => setEditingStudent(true)}
                            >
                                Modifier l'étudiant
                            </button>
                            <hr className="subtle_rule" />
                            <button
                                type="button"
                                className="btn btn-medium danger"
                                disabled={studentBusy}
                                onClick={deleteStudent}
                            >
                                Supprimer l’étudiant
                            </button>
                        </>
                    )}
                    {studentError && (
                        <p className="error" role="alert">
                            {studentError}
                        </p>
                    )}
                </SidePanel>
            )}

            {addingCourse && (
                <SidePanel titleId="admin-add-course-title" busy={courseBusy} onClose={() => setAddingCourse(false)}>
                    <h2 id="admin-add-course-title">Ajouter un cours</h2>
                    <CourseTemplateForm
                        onNotify={notify}
                        onBusyChange={setCourseBusy}
                        onCancel={() => setAddingCourse(false)}
                        onSaved={() => {
                            setAddingCourse(false)
                            setCourseSearch('')
                            setCourseLevel(null)
                        }}
                    />
                </SidePanel>
            )}
            {editingCourse && (
                <SidePanel titleId="admin-course-title" busy={courseBusy} onClose={() => setEditingCourse(null)}>
                    <span className="section_kicker">Modifier un cours</span>
                    <h2 id="admin-course-title">{formatCourseName(editingCourse.name)}</h2>
                    <CourseTemplateForm
                        onNotify={notify}
                        key={editingCourse.id}
                        course={editingCourse}
                        onBusyChange={setCourseBusy}
                        onSaved={() => {
                            setEditingCourse(null)
                            setRefresh((n) => n + 1)
                        }}
                    />
                    <hr className="subtle_rule" />
                    <button
                        type="button"
                        className="btn btn-medium danger"
                        disabled={courseBusy}
                        onClick={deleteCourse}
                    >
                        Supprimer le cours
                    </button>
                    {courseError && (
                        <p className="error" role="alert">
                            {courseError}
                        </p>
                    )}
                </SidePanel>
            )}
            {creatingSlot && (
                <SidePanel
                    titleId="admin-create-slot-title"
                    busy={busy}
                    onClose={() => {
                        setCreatingSlot(false)
                        setSlotError('')
                    }}
                >
                    <div id="admin-create-slot-panel">
                        <h2 id="admin-create-slot-title">Ajouter un créneau</h2>
                        {slotForm}
                        {slotError && (
                            <p className="error" role="alert">
                                {slotError}
                            </p>
                        )}
                    </div>
                </SidePanel>
            )}
            {editingSlot && (
                <SidePanel
                    titleId="admin-edit-slot-title"
                    busy={busy}
                    onClose={() => {
                        setSelected(editingSlot)
                        setEditingSlot(null)
                        setSlotError('')
                    }}
                >
                    <span className="section_kicker">Modifier une séance</span>
                    <h2 id="admin-edit-slot-title">{formatCourseName(editingSlot.title || editingSlot.course)}</h2>
                    {slotForm}
                    {slotError && (
                        <p className="error" role="alert">
                            {slotError}
                        </p>
                    )}
                </SidePanel>
            )}
            {selected && (
                <SidePanel titleId="admin-slot-title" busy={busy} onClose={() => setSelected(null)}>
                    <div className="admin_toast_region" role="status" aria-live="polite" aria-atomic="true">
                        {toast && <ToastMessage key={toast.id} message={toast.message} />}
                    </div>
                    <span className="section_kicker">Détail du créneau</span>
                    <h2 id="admin-slot-title">{formatCourseName(selected.title || 'Séance')}</h2>
                    {selected.hiddenFromStudents && <p className="muted">Créneau masqué aux étudiants</p>}

                    <p>{dateLabel(selected.startsAt)}</p>
                    <p className="muted">
                        Durée :{' '}
                        {(
                            (new Date(selected.endsAt).getTime() - new Date(selected.startsAt).getTime()) /
                            3600000
                        ).toLocaleString('fr-FR')}{' '}
                        h · {selected.teacher || 'Professeur à définir'}
                    </p>
                    <hr className="subtle_rule" />
                    <h3>
                        Étudiants de la séance –{' '}
                        {selected.reserved >= selected.capacity
                            ? 'Complet'
                            : `${selected.reserved}/${selected.capacity}`}
                    </h3>
                    <div className="field_spacing">
                        <button
                            className="btn btn_add"
                            type="button"
                            disabled={busy || !canAdd}
                            aria-expanded={studentSearchOpen}
                            aria-controls="slot-student-search"
                            onClick={() => setStudentSearchOpen((open) => !open)}
                        >
                            Ajouter un étudiant
                        </button>
                        {!canAdd && (
                            <p className="muted">
                                <br />
                                Ajout impossible : ce créneau est passé, bloqué ou complet.
                            </p>
                        )}
                        {studentSearchOpen && canAdd && (
                            <div id="slot-student-search" className="slot_student_search">
                                <label htmlFor="booking-student-search">Rechercher un étudiant</label>
                                <input
                                    id="booking-student-search"
                                    type="search"
                                    placeholder="Nom ou adresse email"
                                    autoFocus
                                    value={studentSearch}
                                    disabled={busy}
                                    onChange={(event) => setStudentSearch(event.target.value)}
                                />
                                <p className="muted">
                                    Cliquez sur un étudiant pour l’ajouter. Une séance de son cours acheté sera utilisée.
                                </p>
                                <div className="slot_student_results" aria-label="Étudiants disponibles" aria-busy={busy}>
                                    {matchingStudents.map(({ student, entitlement }) => (
                                        <button
                                            key={entitlement.id}
                                            className="slot_student_result"
                                            type="button"
                                            disabled={busy}
                                            aria-label={`Ajouter ${student.name} au cours`}
                                            onClick={() => addStudent(entitlement.id)}
                                        >
                                            <span className="slot_student_result_details">
                                                <strong>{student.name}</strong>
                                                <small>
                                                    {formatCourseName(entitlement.course)} ·{' '}
                                                    {
                                                        courseLevels[
                                                            courses.find((course) => course.id === entitlement.courseId)
                                                                ?.level ?? 'INITIATION'
                                                        ]
                                                    }{' '}
                                                    · {entitlement.remaining}{' '}
                                                    {entitlement.remaining > 1 ? 'séances restantes' : 'séance restante'}
                                                </small>
                                            </span>
                                            <span className="slot_student_result_add" aria-hidden="true" />
                                        </button>
                                    ))}
                                </div>
                                {matchingStudents.length === 0 && (
                                    <p className="muted" role="status">
                                        {eligible.length === 0
                                            ? 'Aucun étudiant ne dispose de séances valides.'
                                            : 'Aucun étudiant ne correspond à votre recherche.'}
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                    {selected.students?.length ? (
                        <ul className="session_student_list directory_list" aria-label="Étudiants inscrits">
                            {selected.students.map((student) => {
                                const profile = students.find((item) => item.id === student.id)
                                const entitlement = profile?.entitlements.find(
                                    (item) => item.id === student.entitlementId,
                                )
                                const courseName = entitlement?.course ?? student.course
                                const level =
                                    courses.find((course) => course.id === entitlement?.courseId)?.level ?? student.level
                                const precedingSessions = entitlement?.bookings.filter(
                                    (booking) =>
                                        booking.id !== student.bookingId &&
                                        booking.status !== 'CANCELLED' &&
                                        new Date(booking.startsAt) < new Date(selected.startsAt),
                                ).length ?? 0

                                return (
                                    <li key={student.bookingId}>
                                        <div className="session_student_row">
                                            <div className="people_directory_details">
                                                <div className="session_student_heading">
                                                    <button
                                                        type="button"
                                                        className="student_profile_link"
                                                        disabled={busy}
                                                        onClick={() => {
                                                            if (!profile) return
                                                            setSelected(null)
                                                            setStudent(profile)
                                                            setEditingStudent(false)
                                                            setStudentError('')
                                                        }}
                                                    >
                                                        <strong>{student.name}</strong>
                                                    </button>
                                                    {student.attendance && (
                                                        <span
                                                            className="badge"
                                                            data-tone={
                                                                student.attendance === 'ABSENT'
                                                                    ? 'danger'
                                                                    : student.attendance === 'UNMARKED'
                                                                      ? 'neutral'
                                                                      : undefined
                                                            }
                                                        >
                                                            {
                                                                {
                                                                    PRESENT: 'Présent',
                                                                    ABSENT: 'Absent',
                                                                    UNMARKED: 'Non pointé',
                                                                }[student.attendance]
                                                            }
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="session_student_course">
                                                    <span>
                                                        {courseName && formatCourseName(courseName)}
                                                        {entitlement && ` (${precedingSessions + 1}/${entitlement.total})`}
                                                    </span>
                                                    {level && (
                                                        <span className="badge" data-level={level}>
                                                            {courseLevels[level]}
                                                        </span>
                                                    )}
                                                </div>
                                                <span>
                                                    {student.teacher
                                                        ? `Avec ${student.teacher}`
                                                        : 'Professeur à définir'}
                                                </span>
                                            </div>
                                        </div>
                                        <StudentNotes bookingId={student.bookingId} studentName={student.name} readOnly />
                                        {student.status === 'BOOKED' && (
                                            <BookingActions
                                                compact
                                                bookingId={student.bookingId}
                                                currentSlotId={selected.id}
                                                currentEntitlementId={student.entitlementId}
                                                currentTeacherId={student.teacherId}
                                                teacherOptions={teachers}
                                                courseOptions={profile?.entitlements
                                                    .filter(
                                                        (ent) =>
                                                            ent.id === student.entitlementId ||
                                                            (ent.status === 'ACTIVE' &&
                                                                ent.remaining > 0 &&
                                                                new Date(ent.expiresAt) > new Date()),
                                                    )
                                                    .map((ent) => ({
                                                        id: ent.id,
                                                        course: ent.course,
                                                        level: courses.find((course) => course.id === ent.courseId)?.level,
                                                    }))}
                                                busy={busy}
                                                onBusyChange={setBusy}
                                                onNotify={notify}
                                                onMoved={(moved) => updateIndividualBooking(student.bookingId, moved)}
                                                onCancelled={() => updateIndividualBooking(student.bookingId)}
                                            />
                                        )}
                                    </li>
                                )
                            })}
                        </ul>
                    ) : (
                        <p className="muted">Aucun étudiant inscrit à cette séance.</p>
                    )}
                    {bookingError && <Toast message={bookingError} variant="error" />}
                    {slotError && (
                        <p className="error" role="alert">
                            {slotError}
                        </p>
                    )}
                    <div className="form_actions slot_detail_actions">
                        <button
                            className="btn btn-medium"
                            disabled={busy}
                            onClick={() => {
                                const date = new Date(selected.startsAt)
                                const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
                                setStart(local.toISOString().slice(0, 16))
                                setDurationMinutes((new Date(selected.endsAt).getTime() - date.getTime()) / 60000)
                                setCapacity(selected.capacity)
                                setSlotTitle(selected.title ?? '')
                                setHiddenFromStudents(!!selected.hiddenFromStudents)
                                setTeacherIds(
                                    selected.teachers?.map((teacher) => teacher.id) ??
                                        (selected.teacherId ? [selected.teacherId] : []),
                                )
                                setEditingSlot(selected)
                                setSelected(null)
                                setMessage('')
                                setSlotError('')
                            }}
                        >
                            Modifier la séance
                        </button>
                    </div>
                    <hr className="subtle_rule" />
                    <button type="button" className="btn btn-medium danger" disabled={busy} onClick={remove}>
                        Supprimer la séance
                    </button>
                </SidePanel>
            )}
        </>
    )
}
