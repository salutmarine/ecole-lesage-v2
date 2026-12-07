import { useEffect, useState } from 'react'
import PlanningArrow from '@/components/planning-arrow'
import SidePanel from '@/components/side-panel'
import { apiFetch } from '@/lib/client-api'
import { courseLevels, type CourseLevel } from '@/lib/course-levels'
import { formatCourseName } from '@/lib/course-name'
import type { AdminInsights } from '@/lib/admin-insights'

const number = new Intl.NumberFormat('fr-FR')
const date = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeZone: 'Europe/Paris' })
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 })
const normalized = (value: string) => value.toLocaleLowerCase('fr-FR').normalize('NFD').replace(/\p{M}/gu, '')
const ratio = (day: AdminInsights['days'][number]) => day.reserved / day.seats
const plural = (count: number, singular: string, multiple = `${singular}s`) =>
    `${number.format(count)} ${count === 1 ? singular : multiple}`

type InsightsProps = {
    courses: { id: string; level: CourseLevel }[]
    onOpenStudent: (id: string) => boolean
}

export default function InsightsDashboard(props: InsightsProps) {
    const [data, setData] = useState<AdminInsights>()
    const [error, setError] = useState(false)
    const [attempt, setAttempt] = useState(0)

    useEffect(() => {
        const controller = new AbortController()
        apiFetch('/api/admin/insights', { cache: 'no-store', signal: controller.signal })
            .then((response) => {
                if (!response.ok) throw Error()
                return response.json()
            })
            .then((result: AdminInsights) => {
                if (!controller.signal.aborted) setData(result)
            })
            .catch(() => {
                if (!controller.signal.aborted) setError(true)
            })
        return () => controller.abort()
    }, [attempt])

    if (error) {
        return (
            <div className="insights_panel">
                <p role="alert">Impossible de charger les statistiques.</p>
                <button className="btn" type="button" onClick={() => {
                    setError(false)
                    setAttempt((value) => value + 1)
                }}>
                    Réessayer
                </button>
            </div>
        )
    }

    return data ? <InsightsContent data={data} {...props} /> : <p role="status">Chargement des statistiques…</p>
}

function InsightsContent({ data, courses, onOpenStudent }: InsightsProps & { data: AdminInsights }) {
    const [query, setQuery] = useState('')
    const [detail, setDetail] = useState<{
        kicker: string
        title: string
        level?: CourseLevel
        students: (AdminInsights['students'][number] & { credits?: AdminInsights['expiringStudents'][number]['credits'] })[]
    } | null>(null)
    const [profileError, setProfileError] = useState(false)
    function openProfile(id: string) {
        const opened = onOpenStudent(id)
        setProfileError(!opened)
        if (opened) setDetail(null)
    }
    const byName = (a: AdminInsights['courses'][number], b: AdminInsights['courses'][number]) =>
        a.name.localeCompare(b.name, 'fr')
    const leadingCourses = data.courses.filter((course) => course.bookings > 0)
        .sort((a, b) => b.bookings - a.bookings || byName(a, b)).slice(0, 5)
    const leastRequestedCourses = [...data.courses]
        .sort((a, b) => a.bookings - b.bookings || byName(a, b)).slice(0, 5)
    const maxBookings = leadingCourses[0]?.bookings || 1
    const matchingCourses = [...data.courses]
        .filter((course) => normalized(course.name).includes(normalized(query.trim())))
        .sort((a, b) => b.students.length - a.students.length || a.name.localeCompare(b.name, 'fr'))
    const weekdays = data.days.filter((day) => day.name !== 'samedi' && day.name !== 'dimanche')
    const rankedDays = weekdays.filter((day) => day.seats > 0).sort((a, b) => ratio(b) - ratio(a))
    const busiest = rankedDays[0]
    const quietest = rankedDays.at(-1)

    return (
        <div className="insights_dashboard">
            {profileError && !detail && <p role="alert">Fiche étudiant introuvable.</p>}
            <div className="insights_metrics">
                <div className="insights_metrics_row">
                    <div>
                        <span>Étudiants</span>
                        <strong>{number.format(data.students.length)}</strong>
                    </div>
                    {[
                        {
                            kicker: 'Crédits de cours',
                            title: 'Étudiants avec des séances à réserver',
                            students: data.activeStudents,
                        },
                        {
                            kicker: 'Première réservation',
                            title: 'Étudiants n’ayant encore jamais réservé',
                            students: data.neverBookedStudents,
                        },
                        {
                            kicker: 'Expiration des crédits',
                            title: 'Étudiants dont des séances expirent dans les 30 jours',
                            students: data.expiringStudents,
                        },
                    ].map((metric) => (
                        <button key={metric.title} type="button" aria-haspopup="dialog" onClick={() => setDetail(metric)}>
                            <span>{metric.title}</span>
                            <strong>{number.format(metric.students.length)}</strong>
                            <PlanningArrow />
                        </button>
                    ))}
                </div>
                <div className="insights_metrics_row insights_metrics_activity">
                    <div>
                        <span>Taux d’absence sur les 30 derniers jours</span>
                        <strong>{data.last30Days.attendanceRecorded
                            ? percent.format(data.last30Days.absences / data.last30Days.attendanceRecorded)
                            : '—'}</strong>
                        <small>{data.last30Days.attendanceRecorded
                            ? `${plural(data.last30Days.absences, 'absence')} sur ${plural(data.last30Days.attendanceRecorded, 'pointage')}`
                            : 'Aucun pointage renseigné'}</small>
                    </div>
                    <div>
                        <span>Réservations hors annulations</span>
                        <strong>{number.format(data.reservations)}</strong>
                    </div>
                    <div>
                        <span>Remplissage des séances passées</span>
                        <strong>{data.capacity ? percent.format(data.reserved / data.capacity) : '—'}</strong>
                    </div>
                </div>
            </div>

            <section className="insights_panel insights_occupancy" aria-labelledby="insights-occupancy">
                <h2 id="insights-occupancy">Remplissage par jour</h2>
                <p className="insights_note">Places réservées sur les places proposées, du lundi au vendredi.</p>
                {busiest && quietest ? (
                    <>
                        <div className="insights_extremes">
                            <div>
                                <span>Le plus rempli</span>
                                <strong>{busiest.name} · {percent.format(ratio(busiest))}</strong>
                            </div>
                            <div>
                                <span>Le moins rempli</span>
                                <strong>{quietest.name} · {percent.format(ratio(quietest))}</strong>
                            </div>
                        </div>
                        <ul className="insights_weekdays">
                            {weekdays.map((day) => (
                                <li key={day.name}>
                                    <strong>{day.name}</strong>
                                    <div className="insights_bar" aria-hidden="true">
                                        <span data-peak={busiest.name === day.name ? '' : undefined}
                                            style={{ width: `${day.seats ? Math.min(1, ratio(day)) * 100 : 0}%` }} />
                                    </div>
                                    <span>{day.seats ? percent.format(ratio(day)) : '—'}</span>
                                    <small>{day.seats ? `${number.format(day.reserved)} / ${number.format(day.seats)} places` : 'Aucune séance'}</small>
                                </li>
                            ))}
                        </ul>
                    </>
                ) : <p className="insights_empty">Aucune séance passée à analyser.</p>}
            </section>

            <div className="insights_columns">
                {[
                    {
                        id: 'insights-demand',
                        title: 'Cours les plus demandés',
                        courses: leadingCourses,
                        empty: 'Aucune réservation enregistrée.',
                    },
                    {
                        id: 'insights-low-demand',
                        title: 'Cours les moins demandés',
                        courses: leastRequestedCourses,
                        empty: 'Aucun cours au catalogue.',
                    },
                ].map(({ id, title, courses, empty }) => (
                    <section key={id} className="insights_panel" aria-labelledby={id}>
                        <h2 id={id}>{title}</h2>
                        <p className="insights_note">Classement par nombre de réservations, hors annulations.</p>
                        {courses.length ? (
                            <ol className="insights_ranked">
                                {courses.map((course) => (
                                    <li key={course.id}>
                                        <div className="insights_ranked_label">
                                            <strong>{formatCourseName(course.name)}</strong>
                                            <span>{number.format(course.bookings)}</span>
                                        </div>
                                        <div className="insights_bar" aria-hidden="true">
                                            <span style={{ width: `${course.bookings / maxBookings * 100}%` }} />
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        ) : <p className="insights_empty">{empty}</p>}
                    </section>
                ))}
            </div>

            <section className="insights_panel" aria-labelledby="insights-participation">
                <h2 id="insights-participation">Top 3 des étudiants</h2>
                <p className="insights_note">Classement par nombre de présences confirmées.</p>
                {data.participants.length ? (
                    <ol className="insights_ranked insights_participants">
                        {data.participants.map((student, index) => (
                            <li key={student.id}>
                                <span className="insights_rank" aria-hidden="true">{index + 1}</span>
                                <div>
                                    <button type="button" className="student_profile_link" aria-haspopup="dialog"
                                        onClick={() => openProfile(student.id)}>
                                        <strong>{student.name}</strong>
                                    </button>
                                    <small>{plural(student.count, 'présence')}</small>
                                </div>
                            </li>
                        ))}
                    </ol>
                ) : <p className="insights_empty">Aucune présence confirmée.</p>}
            </section>

            <section className="insights_panel" aria-labelledby="insights-teachers">
                <h2 id="insights-teachers">Cours de prédilection des professeurs</h2>
                <p className="insights_note">Cours les plus souvent enseignés selon les affectations aux séances passées.</p>
                {data.teachers.length ? (
                    <ul className="insights_teachers">
                        {data.teachers.map((teacher) => (
                            <li key={teacher.id}>
                                <strong>{teacher.name}</strong>
                                <ul>
                                    {teacher.courses.map((course) => (
                                        <li key={course.id}>
                                            <PlanningArrow />
                                            {formatCourseName(course.name)}{' '}
                                            <small>({number.format(course.count)})</small>
                                        </li>
                                    ))}
                                </ul>
                            </li>
                        ))}
                    </ul>
                ) : <p className="insights_empty">Aucune affectation à une séance passée.</p>}
            </section>

            <section className="insights_panel" aria-labelledby="insights-enrollment">
                <h2 id="insights-enrollment">Étudiants par cours</h2>
                <p className="insights_note">Chaque étudiant ayant obtenu le cours est compté une seule fois.</p>
                <label className="insights_search">
                    Rechercher un cours
                    <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
                </label>
                {matchingCourses.length ? (
                    <table className="insights_table" aria-labelledby="insights-enrollment">
                        <thead>
                            <tr><th scope="col">Cours</th><th scope="col">Étudiants</th><th scope="col">Réservations</th></tr>
                        </thead>
                        <tbody>
                            {matchingCourses.map((course) => {
                                const title = formatCourseName(course.name)
                                const openDetails = () => setDetail({
                                    kicker: 'Étudiants par cours',
                                    title,
                                    level: courses.find(({ id }) => id === course.id)?.level,
                                    students: course.students,
                                })
                                return (
                                    <tr key={course.id} onClick={openDetails}>
                                        <th scope="row">
                                            <button type="button" aria-haspopup="dialog" onClick={(event) => {
                                                event.stopPropagation()
                                                openDetails()
                                            }}>
                                                {title}
                                            </button>
                                        </th>
                                        <td>{number.format(course.students.length)}</td>
                                        <td>{number.format(course.bookings)}</td>
                                    </tr>
                                )
                            })}
                        </tbody>
                    </table>
                ) : <p className="insights_empty">Aucun cours trouvé.</p>}
            </section>
            {detail && (
                <SidePanel titleId="insights-students-title" busy={false} onClose={() => {
                    setDetail(null)
                    setProfileError(false)
                }}>
                    <span className="section_kicker">{detail.kicker}</span>
                    <h2 id="insights-students-title">{detail.title}</h2>
                    {detail.level && <span className="badge insights_course_level" data-level={detail.level}>{courseLevels[detail.level]}</span>}
                    {profileError && <p role="alert">Fiche étudiant introuvable.</p>}
                    {detail.students.length ? (
                        <>
                            <p>{plural(detail.students.length, 'étudiant')}</p>
                            <ul className="insights_student_list">
                                {detail.students.map((student) => (
                                    <li key={student.id}>
                                        <button type="button" className="student_profile_link" aria-haspopup="dialog"
                                            onClick={() => openProfile(student.id)}>
                                            {student.lastName.toLocaleUpperCase('fr-FR')} {student.firstName}
                                        </button>
                                        {student.credits && (
                                            <ul>
                                                {student.credits.map((credit, index) => (
                                                    <li key={index}>
                                                        {formatCourseName(credit.course)} · {plural(credit.remaining, 'séance restante')}
                                                        {' · Expire le '}{date.format(new Date(credit.expiresAt))}
                                                    </li>
                                                ))}
                                            </ul>
                                        )}
                                    </li>
                                ))}
                            </ul>
                        </>
                    ) : <p>Aucun étudiant.</p>}
                </SidePanel>
            )}
        </div>
    )
}
