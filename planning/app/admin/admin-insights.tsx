import { useEffect, useState } from 'react'
import { apiFetch } from '@/lib/client-api'
import { formatCourseName } from '@/lib/course-name'
import type { AdminInsights } from '@/lib/admin-insights'

const number = new Intl.NumberFormat('fr-FR')
const percent = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 1 })
const normalized = (value: string) => value.toLocaleLowerCase('fr-FR').normalize('NFD').replace(/\p{M}/gu, '')
const ratio = (day: AdminInsights['days'][number]) => day.reserved / day.seats
const plural = (count: number, singular: string, multiple = `${singular}s`) =>
    `${number.format(count)} ${count === 1 ? singular : multiple}`

export default function InsightsDashboard() {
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

    return data ? <InsightsContent data={data} /> : <p role="status">Chargement des statistiques…</p>
}

function InsightsContent({ data }: { data: AdminInsights }) {
    const [query, setQuery] = useState('')
    const courseDemand = [...data.courses].sort((a, b) => b.bookings - a.bookings || a.name.localeCompare(b.name, 'fr'))
    const leadingCourses = courseDemand.filter((course) => course.bookings > 0).slice(0, 5)
    const matchingCourses = [...data.courses]
        .filter((course) => normalized(course.name).includes(normalized(query.trim())))
        .sort((a, b) => b.students - a.students || a.name.localeCompare(b.name, 'fr'))
    const weekdays = data.days.filter((day) => day.name !== 'samedi' && day.name !== 'dimanche')
    const rankedDays = weekdays.filter((day) => day.seats > 0).sort((a, b) => ratio(b) - ratio(a))
    const busiest = rankedDays[0]
    const quietest = rankedDays.at(-1)

    return (
        <div className="insights_dashboard">
            <dl className="insights_metrics">
                <div>
                    <dt>Étudiants</dt>
                    <dd>{number.format(data.students)}</dd>
                </div>
                <div>
                    <dt>Cours au catalogue</dt>
                    <dd>{number.format(data.courses.length)}</dd>
                </div>
                <div>
                    <dt>Réservations hors annulations</dt>
                    <dd>{number.format(data.reservations)}</dd>
                </div>
                <div>
                    <dt>Remplissage des séances passées</dt>
                    <dd>{data.capacity ? percent.format(data.reserved / data.capacity) : '—'}</dd>
                </div>
            </dl>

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
                <section className="insights_panel" aria-labelledby="insights-demand">
                    <h2 id="insights-demand">Cours les plus demandés</h2>
                    <p className="insights_note">Classement par nombre de réservations, hors annulations.</p>
                    {leadingCourses.length ? (
                        <ol className="insights_ranked">
                            {leadingCourses.map((course) => (
                                <li key={course.id}>
                                    <div className="insights_ranked_label">
                                        <strong>{formatCourseName(course.name)}</strong>
                                        <span>{number.format(course.bookings)}</span>
                                    </div>
                                    <div className="insights_bar" aria-hidden="true">
                                        <span style={{ width: `${course.bookings / leadingCourses[0].bookings * 100}%` }} />
                                    </div>
                                </li>
                            ))}
                        </ol>
                    ) : <p className="insights_empty">Aucune réservation enregistrée.</p>}
                </section>

                <section className="insights_panel" aria-labelledby="insights-participation">
                    <h2 id="insights-participation">Top 3 des étudiants</h2>
                    <p className="insights_note">Classement par nombre de présences confirmées.</p>
                    {data.participants.length ? (
                        <ol className="insights_ranked insights_participants">
                            {data.participants.map((student, index) => (
                                <li key={student.id}>
                                    <span className="insights_rank" aria-hidden="true">{index + 1}</span>
                                    <div>
                                        <strong>{student.name}</strong>
                                        <small>{plural(student.count, 'présence')}</small>
                                    </div>
                                </li>
                            ))}
                        </ol>
                    ) : <p className="insights_empty">Aucune présence confirmée.</p>}
                </section>
            </div>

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
                                            <span>{formatCourseName(course.name)}</span>
                                            <small>{plural(course.count, 'séance')}</small>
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
                            {matchingCourses.map((course) => (
                                <tr key={course.id}>
                                    <th scope="row">{formatCourseName(course.name)}</th>
                                    <td>{number.format(course.students)}</td>
                                    <td>{number.format(course.bookings)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                ) : <p className="insights_empty">Aucun cours trouvé.</p>}
            </section>
        </div>
    )
}
