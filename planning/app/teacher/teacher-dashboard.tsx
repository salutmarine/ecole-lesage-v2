import { apiFetch } from '@/lib/client-api'
import { formatCourseName } from '@/lib/course-name'
import { useEffect, useState } from 'react'
import { parisDate } from '@/lib/agenda-period'
import { courseLevels } from '@/lib/course-levels'
import { MonthCalendar, type CalendarSlot } from '@/components/month-calendar'
import SidePanel from '@/components/side-panel'
import Toast from '@/components/toast'
import AttendanceControl from './attendance-control'
import StudentNotes from '@/components/student-notes'

type SessionStudent = NonNullable<CalendarSlot['students']>[number]
type StudentGroup = 'unassigned' | 'mine' | 'others'

const sessionDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'full', timeZone: 'Europe/Paris' })
const sidebarDate = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'Europe/Paris',
})
const sessionTime = new Intl.DateTimeFormat('fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Europe/Paris',
})

const attendanceLabels = {
    PRESENT: 'Présent',
    ABSENT: 'Absent',
    UNMARKED: 'Non pointé',
}

export default function TeacherDashboard({ user }: { user: { id: string; firstName: string; lastName: string } }) {
    const [selected, setSelected] = useState<CalendarSlot | null>(null)
    const [refresh, setRefresh] = useState(0)
    const [claiming, setClaiming] = useState<string | null>(null)
    const [claimError, setClaimError] = useState('')
    const [claimStatus, setClaimStatus] = useState('')
    const [studentGroup, setStudentGroup] = useState<StudentGroup | null>(null)
    const [callingRoll, setCallingRoll] = useState(false)
    const [attendanceBusy, setAttendanceBusy] = useState(false)
    const [today, setToday] = useState('')
    const [todaySlots, setTodaySlots] = useState<CalendarSlot[] | null>(null)
    const [todayError, setTodayError] = useState(false)
    const busy = !!claiming || attendanceBusy

    useEffect(() => {
        const updateDay = () => setToday(parisDate(new Date()))
        updateDay()
        const interval = window.setInterval(updateDay, 30_000)
        return () => window.clearInterval(interval)
    }, [])

    useEffect(() => {
        if (!today) return
        const controller = new AbortController()
        setTodayError(false)
        async function loadToday() {
            try {
                const response = await apiFetch(`/api/slots?month=${today.slice(0, 7)}`, {
                    cache: 'no-store',
                    signal: controller.signal,
                })
                if (!response.ok) throw Error()
                const slots: CalendarSlot[] = await response.json()
                if (!controller.signal.aborted) setTodaySlots(slots)
            } catch {
                if (!controller.signal.aborted) setTodayError(true)
            }
        }
        void loadToday()
        return () => controller.abort()
    }, [today, refresh])

    const todaySessions = (todaySlots ?? [])
        .filter((slot) =>
            !slot.blocked &&
            parisDate(new Date(slot.startsAt)) === today &&
            (slot.teacherId === user.id ||
                slot.teachers?.some((teacher) => teacher.id === user.id) ||
                slot.students?.some((student) => student.teacherId === user.id)),
        )
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt))

    function close() {
        setCallingRoll(false)
        setClaimError('')
        setClaimStatus('')
        setStudentGroup(null)
        setSelected(null)
        setRefresh((value) => value + 1)
    }

    function updateStudent(bookingId: string, update: Partial<SessionStudent>) {
        setSelected(
            (current) =>
                current && {
                    ...current,
                    students: current.students?.map((student) =>
                        student.bookingId === bookingId ? { ...student, ...update } : student,
                    ),
                },
        )
        setRefresh((value) => value + 1)
    }

    async function claimStudent(student: SessionStudent, release: boolean) {
        if (!selected || busy) return
        const { bookingId } = student
        setClaiming(bookingId)
        setClaimError('')
        setClaimStatus('')
        try {
            const response = await apiFetch('/api/teacher/assignments', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slotId: selected.id, bookingIds: [bookingId], release }),
            })
            const data = await response.json()
            if (!response.ok) throw Error(data.error || 'Prise en charge impossible.')
            updateStudent(bookingId, {
                teacherId: release ? null : user.id,
                teacher: release ? null : `${user.firstName} ${user.lastName}`,
            })
            if (release ? mine.length === 1 : unassigned.length === 1) {
                setStudentGroup(release ? 'unassigned' : 'mine')
            }
            setClaimStatus(
                release
                    ? `${student.name} est de nouveau disponible.`
                    : `${student.name} a bien été ajouté à mes étudiants.`,
            )
        } catch (error) {
            setClaimError(error instanceof Error ? error.message : 'Prise en charge impossible.')
        } finally {
            setClaiming(null)
        }
    }

    const students = selected?.students ?? []
    const canAssign = !!selected && !selected.blocked && Date.parse(selected.endsAt) > Date.now()
    const unassigned = students.filter((student) => !student.teacherId)
    const mine = students.filter((student) => student.teacherId === user.id)
    const others = students.filter((student) => student.teacherId && student.teacherId !== user.id)
    const groups = [
        { id: 'mine', title: 'Mes étudiants', students: mine },
        { id: 'others', title: 'Avec un collègue', students: others },
        { id: 'unassigned', title: 'Sans professeur', students: unassigned },
    ] as const
    const activeGroup = groups.find((group) => group.id === studentGroup) ?? groups[0]

    function studentCourseLabel({ course, courseProgress }: SessionStudent) {
        if (!course) return null
        const name = formatCourseName(course)
        if (!courseProgress) return name
        const { sessionNumber, total } = courseProgress
        return `${name} (${sessionNumber}/${total})`
    }

    function renderStudent(student: SessionStudent) {
        const attendance = student.attendance ?? 'UNMARKED'
        const isMine = student.teacherId === user.id
        const mayClaim = canAssign && student.status === 'BOOKED' && !student.teacherId
        const mayRelease = canAssign && student.status === 'BOOKED' && isMine && attendance === 'UNMARKED'

        return (
            <li key={student.bookingId}>
                <div className="session_student_row">
                    <div className="people_directory_details">
                        <div className="session_student_heading">
                            <strong>{student.name}</strong>
                            {isMine && (
                                <span
                                    className="badge"
                                    data-tone={
                                        attendance === 'ABSENT'
                                            ? 'danger'
                                            : attendance === 'UNMARKED'
                                              ? 'neutral'
                                              : undefined
                                    }
                                >
                                    {attendanceLabels[attendance]}
                                </span>
                            )}
                        </div>
                        <div className="session_student_course">
                            <span>{studentCourseLabel(student)}</span>
                            {student.level && (
                                <span className="badge" data-level={student.level}>
                                    {courseLevels[student.level]}
                                </span>
                            )}
                        </div>
                        {!isMine && student.teacher && <span>Avec {student.teacher}</span>}
                    </div>
                </div>
                <StudentNotes bookingId={student.bookingId} studentName={student.name} notesCount={student.notesCount} />
                {(mayClaim || mayRelease) && (
                    <div className="spaced_actions">
                        <button
                            type="button"
                            className={mayRelease ? 'btn danger' : 'btn'}
                            disabled={busy}
                            aria-label={`${mayRelease ? 'Libérer' : 'Prendre en charge'} ${student.name}`}
                            onClick={() => void claimStudent(student, mayRelease)}
                        >
                            {claiming === student.bookingId
                                ? 'Enregistrement…'
                                : mayRelease
                                  ? 'Libérer l’étudiant'
                                  : 'Prendre en charge'}
                        </button>
                    </div>
                )}
            </li>
        )
    }

    return (
        <>
            <div className="workspace">
                <div className="workspace_sidebar">
                    <div className="hero_panel">
                        <div>
                            <div className="section_kicker">Professeur</div>
                            <h1>Bonjour {user.firstName}</h1>
                            <p>Consultez et organisez vos journées depuis le calendrier.</p>
                        </div>
                    </div>
                    {today && <section className="sidebar teacher_today" aria-labelledby="teacher-today-title">
                        <h2 id="teacher-today-title" className="teacher_today_title">
                            {sidebarDate.format(new Date(`${today}T12:00:00Z`))}
                        </h2>
                        {todayError ? (
                            <p className="muted" role="status">Impossible de charger les séances du jour.</p>
                        ) : !todaySlots ? null : todaySessions.length ? (
                            <ul className="directory_list">
                                {todaySessions.map((slot) => {
                                    const courses = [...new Set((slot.students ?? []).flatMap((student) =>
                                        student.teacherId === user.id && student.course ? [student.course] : [],
                                    ))]
                                    return (
                                        <li key={slot.id}>
                                            <button
                                                className={`nav_item teacher_today_session${slot.hiddenFromStudents ? ' teacher_today_session_pink' : ''}`}
                                                type="button"
                                                onClick={() => setSelected(slot)}
                                            >
                                                <span className="muted">
                                                    {sessionTime.format(new Date(slot.startsAt))} –{' '}
                                                    {sessionTime.format(new Date(slot.endsAt))}
                                                </span>
                                                <span>{formatCourseName(slot.title || slot.course)}</span>
                                            </button>
                                            {courses.length > 0 && (
                                                <ul className="teacher_today_courses">
                                                    {courses.map((course) => (
                                                        <li key={course}>
                                                            <svg className="planning-arrow" viewBox="0 0 28 18" fill="none" aria-hidden="true">
                                                                <path d="M0 9h26M18 1l8 8-8 8" stroke="currentColor" strokeWidth="1" />
                                                            </svg>
                                                            <span>{formatCourseName(course)}</span>
                                                        </li>
                                                    ))}
                                                </ul>
                                            )}
                                        </li>
                                    )
                                })}
                            </ul>
                        ) : (
                            <p className="muted">Aucune séance prévue aujourd’hui.</p>
                        )}
                    </section>}
                </div>
                <div className="content content_surface">
                    <MonthCalendar mode="teacher" refresh={refresh} onSelect={setSelected} />
                </div>
            </div>

            {selected && (
                <SidePanel titleId="teacher-session-title" busy={busy} onClose={close}>
                    <span className="section_kicker">Détail du créneau</span>
                    <h2 id="teacher-session-title">{callingRoll ? 'Faire l’appel' : formatCourseName(selected.title || 'Séance')}</h2>
                    <p>
                        {sessionDate.format(new Date(selected.startsAt))} de{' '}
                        {sessionTime.format(new Date(selected.startsAt))} à{' '}
                        {sessionTime.format(new Date(selected.endsAt))}
                    </p>
                    <p className="muted">
                        Durée :{' '}
                        {((Date.parse(selected.endsAt) - Date.parse(selected.startsAt)) / 3600000).toLocaleString(
                            'fr-FR',
                        )}{' '}
                        h
                        <br />
                        {selected.reserved} {selected.reserved === 1 ? 'étudiant inscrit' : 'étudiants inscrits'} sur{' '}
                        {selected.capacity} places
                    </p>
                    {selected.hiddenFromStudents && <p className="muted">Créneau masqué aux étudiants</p>}
                    {selected.blocked && <p className="muted">Créneau bloqué</p>}
                    {claimError && (
                        <p className="error" role="alert">
                            {claimError}
                        </p>
                    )}
                    {claimStatus && <Toast message={claimStatus} variant="success" />}

                    {callingRoll ? (
                        <>
                            <p className="muted" role="status">
                                Chaque pointage est enregistré immédiatement.
                            </p>
                            <ul className="session_student_list directory_list">
                                {mine.map((student) => (
                                    <li key={student.bookingId}>
                                        <AttendanceControl
                                            bookingId={student.bookingId}
                                            initialAttendance={student.attendance ?? 'UNMARKED'}
                                            studentName={student.name}
                                            canEdit={!busy}
                                            variant="rollcall"
                                            onBusyChange={setAttendanceBusy}
                                            onUpdated={(attendance) => updateStudent(student.bookingId, { attendance })}
                                        />
                                        <p className="muted">{studentCourseLabel(student)}</p>
                                    </li>
                                ))}
                            </ul>
                            <div className="form_actions spaced_actions">
                                <button
                                    type="button"
                                    className="btn btn-medium secondary"
                                    disabled={busy}
                                    onClick={() => setCallingRoll(false)}
                                >
                                    Terminer l’appel
                                </button>
                            </div>
                        </>
                    ) : (
                        <>
                            {!students.length && <p className="muted">Aucun étudiant inscrit à cette séance.</p>}
                            {!!students.length && (
                                <div
                                    className="session_student_filters"
                                    role="group"
                                    aria-label="Afficher les étudiants"
                                >
                                    {groups.map((group) => (
                                        <button
                                            key={group.id}
                                            type="button"
                                            className="nav_item"
                                            aria-pressed={group.id === activeGroup.id}
                                            aria-controls="session-students"
                                            disabled={busy}
                                            onClick={() => setStudentGroup(group.id)}
                                        >
                                            <span>{group.title}</span>{' '}
                                            <span className="badge" data-tone="neutral">
                                                {group.students.length}
                                            </span>
                                        </button>
                                    ))}
                                </div>
                            )}
                            {!!students.length && (
                                <section id="session-students" aria-label={activeGroup.title}>
                                    {activeGroup.id === 'mine' && mine.length > 0 && (
                                        <button
                                            type="button"
                                            className="btn session_rollcall"
                                            disabled={busy}
                                            onClick={() => {
                                                setClaimError('')
                                                setClaimStatus('')
                                                setCallingRoll(true)
                                            }}
                                        >
                                            Faire l’appel
                                        </button>
                                    )}
                                    {activeGroup.students.length ? (
                                        <ul className="session_student_list directory_list">
                                            {activeGroup.students.map(renderStudent)}
                                        </ul>
                                    ) : (
                                        <p className="directory_empty">
                                            {activeGroup.id === 'unassigned'
                                                ? 'Tous les étudiants ont un professeur.'
                                                : activeGroup.id === 'mine'
                                                  ? 'Vous ne prenez encore aucun étudiant en charge.'
                                                  : 'Aucun étudiant pris en charge par un collègue.'}
                                        </p>
                                    )}
                                </section>
                            )}
                        </>
                    )}
                </SidePanel>
            )}
        </>
    )
}
