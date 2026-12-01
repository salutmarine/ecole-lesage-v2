'use client'
import DatePicker from '@/components/date-picker'
import { useState } from 'react'
import { agendaPeriod, parisDate, type AgendaMode } from '@/lib/agenda-period'
import { downloadPdf } from '@/lib/download-pdf'
export default function AgendaExport() {
    const [mode, setMode] = useState<AgendaMode>('day')
    const [date, setDate] = useState(() => parisDate(new Date()))
    const [busy, setBusy] = useState(false)
    const [error, setError] = useState('')
    let preview = ''
    try {
        const period = agendaPeriod(date, mode)
        const format = (day: string) =>
            new Date(`${day}T12:00:00Z`).toLocaleDateString('fr-FR', { dateStyle: 'long', timeZone: 'Europe/Paris' })
        preview =
            mode === 'week' ? `Du ${format(period.firstDay)} au ${format(period.lastDay)}` : format(period.firstDay)
    } catch {
        /* The required date field provides validation before submission. */
    }
    async function download(event: React.FormEvent) {
        event.preventDefault()
        if (busy) return
        setBusy(true)
        setError('')
        try {
            await downloadPdf(`/api/admin/agenda/export?${new URLSearchParams({ mode, date })}`, `agenda-${date}.pdf`)
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Export impossible.')
        } finally {
            setBusy(false)
        }
    }
    return (
        <section className="card agenda_export">
            <h2>Exporter l’agenda en PDF</h2>
            <p className="muted">Tous les cours, horaires, professeurs et étudiants inscrits sur la période choisie.</p>
            <form onSubmit={download}>
                <fieldset disabled={busy}>
                    <div className="attendance_views" role="group" aria-label="Période à exporter">
                        <button
                            type="button"
                            className={mode === 'day' ? 'btn' : 'btn secondary'}
                            aria-pressed={mode === 'day'}
                            onClick={() => setMode('day')}
                        >
                            Une journée
                        </button>
                        <button
                            type="button"
                            className={mode === 'week' ? 'btn' : 'btn secondary'}
                            aria-pressed={mode === 'week'}
                            onClick={() => setMode('week')}
                        >
                            Une semaine
                        </button>
                    </div>
                    <label htmlFor="agenda-export-date">
                        {mode === 'day' ? 'Date à exporter' : 'Choisir un jour de la semaine à exporter'}
                    </label>
                    <DatePicker id="agenda-export-date" value={date} onChange={setDate} required />
                    {preview && (
                        <p className="muted">
                            {preview}
                            {mode === 'week' ? ' · Du lundi au dimanche' : ''}
                        </p>
                    )}
                    <button type="submit" className="btn" disabled={!date}>
                        {busy ? 'Génération du PDF…' : 'Télécharger le PDF'}
                    </button>
                </fieldset>
                {error && (
                    <p className="error" role="alert">
                        {error}
                    </p>
                )}
            </form>
        </section>
    )
}
