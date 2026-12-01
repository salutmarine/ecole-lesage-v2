import { apiFetch } from '@/lib/client-api'
import { formatCourseName } from '@/lib/course-name'
import { useEffect, useState } from 'react'
import { StudentNavigation, useStudentView } from '@/components/student-navigation'
import { courseLevels, type CourseLevel } from '@/lib/course-levels'
import SidePanel from '@/components/side-panel'
import Toast from '@/components/toast'
import BookingActions, { type MovedBooking } from '@/components/booking-actions'
import { CalendarSlot, MonthCalendar, dateLabel } from '@/components/month-calendar'
import { availableEntitlement, reservationUnavailableReason } from '@/lib/student-availability'
type Ent = {
    id: string
    level?: CourseLevel
    courseId: string
    course: string
    total: number
    remaining: number
    bookingDelayHours: number
    expiresAt: string
    purchaseDate: string
    status: string
}
type Booking = {
    id: string
    slotId: string
    entitlementId: string
    course: string
    date: string
    endsAt: string
    teacher: string | null
    status: string
    cancellationHours: number
}

function isUpcomingBooking(booking: Booking, now: number) {
    return booking.status === 'BOOKED' && Date.parse(booking.endsAt) >= now
}

function bookingStatusLabel(booking: Booking, now: number) {
    if (booking.status === 'CANCELLED') return 'Annulée'
    return isUpcomingBooking(booking, now) ? 'Confirmée' : 'Terminée'
}

function BookingPanel({
    booking,
    entitlement,
    busy,
    onClose,
    onCancel,
    onMoved,
    onBusyChange,
}: {
    booking: Booking
    entitlement?: Ent
    busy: boolean
    onClose: () => void
    onCancel: () => void
    onMoved: (booking: MovedBooking) => void
    onBusyChange: (busy: boolean) => void
}) {
    const now = Date.now()
    const canCancel = isUpcomingBooking(booking, now) &&
        new Date(booking.date).getTime() - now >= booking.cancellationHours * 3600000
    return (
        <SidePanel titleId="booking-panel-title" busy={busy} onClose={onClose}>
            <span className="section_kicker">Ma réservation</span>
            <h2 id="booking-panel-title">{formatCourseName(booking.course)}</h2>
            <dl className="admin_settings">
                <div>
                    <dt>Statut</dt>
                    <dd>{bookingStatusLabel(booking, now)}</dd>
                </div>
                <div>
                    <dt>Début</dt>
                    <dd>{dateLabel(booking.date)}</dd>
                </div>
                <div>
                    <dt>Fin</dt>
                    <dd>{dateLabel(booking.endsAt)}</dd>
                </div>
                <div>
                    <dt>Durée</dt>
                    <dd>
                        {(
                            (new Date(booking.endsAt).getTime() - new Date(booking.date).getTime()) /
                            3600000
                        ).toLocaleString('fr-FR')}{' '}
                        h
                    </dd>
                </div>

                {entitlement && (
                    <>
                        <div>
                            <dt>{entitlement.remaining > 1 ? 'Séances restantes' : 'Séance restante'}</dt>
                            <dd>
                                {entitlement.remaining} sur {entitlement.total}
                            </dd>
                        </div>
                        <div>
                            <dt>Validité du cours acheté</dt>
                            <dd>Jusqu’au {new Date(entitlement.expiresAt).toLocaleDateString('fr-FR')}</dd>
                        </div>
                    </>
                )}
            </dl>
            {isUpcomingBooking(booking, now) && (
                <>
                    <p className="muted">
                        Modification ou annulation possible jusqu’à {booking.cancellationHours}{' '}
                        {booking.cancellationHours > 1 ? 'heures' : 'heure'} avant la séance.
                    </p>
                    <BookingActions
                        bookingId={booking.id}
                        busy={busy}
                        onBusyChange={onBusyChange}
                        onMoved={onMoved}
                        canManage={canCancel}
                        onCancelRequest={onCancel}
                    />
                    {!canCancel && <p className="muted">Le délai d’annulation est dépassé.</p>}
                </>
            )}
        </SidePanel>
    )
}

function ReservationsList({ reservations, onSelect }: {
    reservations: Booking[]
    onSelect: (bookingId: string) => void
}) {
    const now = Date.now()
    const upcoming = reservations
        .filter((booking) => isUpcomingBooking(booking, now))
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    const past = reservations
        .filter((booking) => !isUpcomingBooking(booking, now))
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    const groups = [
        { id: 'upcoming-reservations-title', title: 'À venir', bookings: upcoming, empty: 'Aucune réservation à venir.' },
        { id: 'past-reservations-title', title: 'Passées', bookings: past, empty: 'Aucune réservation passée.' },
    ]

    return (
        <section aria-labelledby="student-reservations-title">
            <header className="directory_header">
                <h2 className="view_title" id="student-reservations-title">Mes réservations</h2>
            </header>
            {groups.map(({ id, title, bookings, empty }) => (
                <section key={id} className="student_reservations_section" aria-labelledby={id}>
                    <h3 id={id}>{title}</h3>
                    {bookings.length ? (
                        <ul className="directory_list">
                            {bookings.map((booking) => (
                                <li key={booking.id}>
                                    <button
                                        type="button"
                                        className="directory_row people_directory_row"
                                        aria-haspopup="dialog"
                                        onClick={() => onSelect(booking.id)}
                                    >
                                        <span className="people_directory_details">
                                            <strong>{formatCourseName(booking.course)}</strong>
                                            <time dateTime={booking.date}>{dateLabel(booking.date)}</time>
                                        </span>
                                        <span className="people_directory_details">
                                            {bookingStatusLabel(booking, now)}
                                        </span>
                                        <span className="directory_arrow" aria-hidden="true">›</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    ) : (
                        <p className="directory_empty">{empty}</p>
                    )}
                </section>
            ))}
        </section>
    )
}

export default function StudentDashboard({
    entitlements,
    bookings,
    initialSlot,
    initialEntitlementId,
}: {
    entitlements: Ent[]
    bookings: Booking[]
    initialSlot?: CalendarSlot
    initialEntitlementId?: string
}) {
    const [items, setItems] = useState(entitlements),
        [reservations, setReservations] = useState(bookings),
        [selected, setSelected] = useState<CalendarSlot | null>(initialSlot ?? null),
        [refresh, setRefresh] = useState(0),
        [busy, setBusy] = useState(false),
        [message, setMessage] = useState('')
    const [errorRevision, setErrorRevision] = useState(0)
    const [openedBookingId, setOpenedBookingId] = useState<string | null>(null)
    const { view } = useStudentView()
    useEffect(() => setMessage(''), [view])
    const [successToast, setSuccessToast] = useState<{ id: number; message: string } | null>(null)
    const openedBooking = reservations.find((booking) => booking.id === openedBookingId)
    function entitlementFor(slot: CalendarSlot) {
        return availableEntitlement(items, slot)
    }
    const [selectedEntitlementId, setSelectedEntitlementId] = useState(initialEntitlementId || '')
    const eligibleCourses = selected ? items.filter((item) => !!availableEntitlement([item], selected)) : []
    const current =
        eligibleCourses.length === 1
            ? eligibleCourses[0]
            : eligibleCourses.find((item) => item.id === selectedEntitlementId)
    async function reserve() {
        if (!selected || !current) return
        setBusy(true)
        setMessage('')
        try {
            const r = await apiFetch('/api/bookings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    entitlementId: current.id,
                    slotId: selected.id,
                }),
            })
            const data = await r.json()
            if (!r.ok) throw Error(data.error || 'Réservation refusée')
            setItems((old) => old.map((e) => (e.id === current.id ? { ...e, remaining: e.remaining - 1 } : e)))
            setReservations((old) => [
                ...old,
                {
                    id: data.id,
                    slotId: selected.id,
                    entitlementId: current.id,
                    endsAt: selected.endsAt,
                    teacher: selected.teacher ?? null,
                    course: current.course,
                    date: selected.startsAt,
                    status: 'BOOKED',
                    cancellationHours: selected.cancellationHours ?? 48,
                },
            ])
            setSelected(null)
            setSelectedEntitlementId('')
            setRefresh((n) => n + 1)
            setSuccessToast((previous) => ({
                id: (previous?.id ?? 0) + 1,
                message: 'Réservation confirmée',
            }))
        } catch (e) {
            setErrorRevision((value) => value + 1)
            setMessage(e instanceof Error ? e.message : 'Erreur')
        } finally {
            setBusy(false)
        }
    }
    async function cancel(id: string) {
        if (busy) return
        setBusy(true)
        setMessage('')
        try {
            const r = await apiFetch('/api/bookings', {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id }),
            })
            const data = await r.json()
            if (!r.ok) throw Error(data.error)
            const b = reservations.find((x) => x.id === id)
            setReservations((old) => old.map((x) => (x.id === id ? { ...x, status: 'CANCELLED' } : x)))
            if (b)
                setItems((old) => old.map((e) => (e.id === b.entitlementId ? { ...e, remaining: e.remaining + 1 } : e)))
            setOpenedBookingId(null)
            setRefresh((n) => n + 1)
            setSuccessToast((previous) => ({ id: (previous?.id ?? 0) + 1, message: 'Réservation annulée.' }))
        } catch (e) {
            setMessage(e instanceof Error ? e.message : 'Erreur')
        } finally {
            setBusy(false)
        }
    }
    function moved(booking: MovedBooking) {
        setReservations((current) => current.map((item) => (item.id === booking.id ? booking : item)))
        setRefresh((n) => n + 1)
        setSuccessToast((previous) => ({
            id: (previous?.id ?? 0) + 1,
            message: 'Réservation déplacée.',
        }))
    }
    return (
        <>
            {successToast && <Toast key={successToast.id} message={successToast.message} variant="success" />}
            <div className="workspace">
                <div className="workspace_sidebar">
                    <div className="hero_panel">
                        <div>
                            <div className="section_kicker">Étudiant</div>
                            <h1>Mes cours et réservations</h1>
                            <p>Consultez vos séances restantes, réservez un créneau dans le calendrier et gérez vos réservations.</p>
                        </div>
                    </div>
                    <aside className="sidebar">
                        <StudentNavigation className="student_sidebar_nav" onNavigate={() => setMessage('')} />
                        <section className="student_entitlements">
                            <h2>Mes séances restantes</h2>
                            {items.length === 0 && <p className="muted">Aucun cours acheté.</p>}
                            {items.length > 0 && (
                                <ul className="directory_list">
                                    {items.map((item) => (
                                        <li className="student_entitlement" key={item.id}>
                                            <div className="metric_value">
                                                {item.remaining} <span>sur {item.total}</span>
                                            </div>
                                            <div className="people_directory_details">
                                                <strong>{formatCourseName(item.course)}</strong>
                                                <p className="muted">
                                                    Expire le {new Date(item.expiresAt).toLocaleDateString('fr-FR')}
                                                </p>
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </section>
                    </aside>
                </div>
                <div className="content content_surface" id="student-content">
                    <div className="planning_schedule" hidden={view !== 'planning'}>
                        <MonthCalendar
                            initialDate={initialSlot?.startsAt}
                            mode="student"
                            allowUnavailableSelection
                            canReserveSlot={(slot) => !!entitlementFor(slot)}
                            bookedSlotCourses={Object.fromEntries(
                                reservations
                                    .filter((booking) => booking.status === 'BOOKED' || booking.status === 'COMPLETED')
                                    .map((booking) => [booking.slotId, booking.course]),
                            )}
                            bookedSlotIds={reservations
                                .filter((b) => b.status === 'BOOKED' || b.status === 'COMPLETED')
                                .map((b) => b.slotId)}
                            refresh={refresh}
                            onSelect={(slot) => {
                                const booking = reservations.find(
                                    (b) => b.slotId === slot.id && (b.status === 'BOOKED' || b.status === 'COMPLETED'),
                                )
                                if (booking) {
                                    setOpenedBookingId(booking.id)
                                    setMessage('')
                                } else {
                                    const reason = reservationUnavailableReason(items, slot)
                                    if (reason) {
                                        setErrorRevision((value) => value + 1)
                                        setMessage(reason)
                                        return
                                    }
                                    setSelectedEntitlementId('')
                                    setSelected(slot)
                                    setMessage('')
                                }
                            }}
                        />
                    </div>
                    {view === 'reservations' && (
                        <ReservationsList
                            reservations={reservations}
                            onSelect={(bookingId) => {
                                setOpenedBookingId(bookingId)
                                setMessage('')
                            }}
                        />
                    )}
                </div>
            </div>
            {openedBooking && (
                <BookingPanel
                    key={openedBooking.id}
                    booking={openedBooking}
                    entitlement={items.find((e) => e.id === openedBooking.entitlementId)}
                    busy={busy}
                    onClose={() => setOpenedBookingId(null)}
                    onCancel={() => void cancel(openedBooking.id)}
                    onBusyChange={setBusy}
                    onMoved={moved}
                />
            )}
            {message && !selected && <Toast key={errorRevision} message={message} variant="error" />}
            {selected && (
                <SidePanel titleId="reserve-panel-title" busy={busy} onClose={() => setSelected(null)}>
                    {message && <Toast key={errorRevision} message={message} variant="error" />}
                    <span className="section_kicker">Réserver une séance</span>
                    <h2 id="reserve-panel-title">{formatCourseName(selected.title || 'Séance')}</h2>

                    <p>
                        {new Date(selected.startsAt).toLocaleDateString('fr-FR', {
                            dateStyle: 'full',
                            timeZone: 'Europe/Paris',
                        })}{' '}
                        de{' '}
                        {new Date(selected.startsAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'Europe/Paris',
                        })}{' '}
                        à{' '}
                        {new Date(selected.endsAt).toLocaleTimeString('fr-FR', {
                            hour: '2-digit',
                            minute: '2-digit',
                            timeZone: 'Europe/Paris',
                        })}
                    </p>
                    <p className="muted">
                        Durée :{' '}
                        {(
                            (new Date(selected.endsAt).getTime() - new Date(selected.startsAt).getTime()) /
                            3600000
                        ).toLocaleString('fr-FR')}{' '}
                        h
                    </p>
                    <p className="muted">
                        Places disponibles : {Math.max(0, selected.capacity - selected.reserved)} sur{' '}
                        {selected.capacity}
                    </p>
                    <hr className="subtle_rule" />
                    {eligibleCourses.length === 1 && current ? (
                        <div className="reservation_course_card">
                            <div className="slot_student_course_heading">
                                <strong>{formatCourseName(current.course)}</strong>
                                {current.level && (
                                    <span
                                        className="badge"
                                        data-level={current.level}
                                    >
                                        {courseLevels[current.level]}
                                    </span>
                                )}
                            </div>
                            <p className="muted">
                                {current.remaining}{' '}
                                {current.remaining === 1 ? 'séance disponible' : 'séances disponibles'} sur{' '}
                                {current.total}
                            </p>
                        </div>
                    ) : (
                        <>
                            <label htmlFor="reservation-course">Cours à suivre pendant cette séance</label>
                            <select
                                id="reservation-course"
                                value={selectedEntitlementId}
                                disabled={busy}
                                required
                                onChange={(event) => setSelectedEntitlementId(event.target.value)}
                            >
                                <option value="">Choisir un cours acheté</option>
                                {eligibleCourses.map((course) => (
                                    <option key={course.id} value={course.id}>
                                        {formatCourseName(course.course)}
                                        {course.level ? ` · ${courseLevels[course.level]}` : ''} · {course.remaining}{' '}
                                        séance(s) disponible(s)
                                    </option>
                                ))}
                            </select>
                        </>
                    )}
                    {current && (
                        <p className="muted">
                            {current.remaining === 1
                                ? 'Cette réservation utilisera votre dernière séance disponible.'
                                : `Cette réservation utilisera une de vos ${current.remaining} séances disponibles.`}
                        </p>
                    )}
                    <button className="btn btn-medium" type="button" onClick={reserve} disabled={busy || !current}>
                        {busy ? 'Réservation…' : 'Confirmer la réservation'}
                    </button>
                </SidePanel>
            )}
        </>
    )
}
