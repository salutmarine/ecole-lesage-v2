import { apiFetch } from '@/lib/client-api'
import { useEffect, useState } from 'react'
import { dateLabel } from '@/components/month-calendar'
import Toast from '@/components/toast'
import type { StudentEntitlement } from './student-credits'

type Slot = { id: string; startsAt: string; endsAt: string; places: number; teacher: string | null }
export default function StudentBooking({
    userId,
    studentName,
    entitlement,
    busy,
    onBusyChange,
    onUpdated,
    onNotify,
}: {
    userId: string
    studentName: string
    entitlement: StudentEntitlement
    busy: boolean
    onBusyChange: (busy: boolean) => void
    onUpdated: (entitlement: StudentEntitlement) => void
    onNotify: (message: string) => void
}) {
    const entitlementId = entitlement.id
    const [open, setOpen] = useState(false)
    const [slotId, setSlotId] = useState('')
    const [slots, setSlots] = useState<Slot[]>([])
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const canBook =
        entitlement.status === 'ACTIVE' && entitlement.remaining > 0 && Date.parse(entitlement.expiresAt) > Date.now()
    useEffect(() => {
        if (!open) return
        const controller = new AbortController()
        setLoading(true)
        setError('')
        apiFetch(`/api/admin/available-slots?${new URLSearchParams({ userId, entitlementId })}`, {
            signal: controller.signal,
            cache: 'no-store',
        })
            .then(async (response) => {
                const data = await response.json()
                if (!response.ok) throw Error(data.error || 'Chargement impossible.')
                return data
            })
            .then((data) => {
                if (!controller.signal.aborted) setSlots(data)
            })
            .catch((error) => {
                if (!controller.signal.aborted) setError(error.message)
            })
            .finally(() => {
                if (!controller.signal.aborted) setLoading(false)
            })
        return () => controller.abort()
    }, [entitlementId, open, userId])
    async function submit(event: React.FormEvent) {
        event.preventDefault()
        const slot = slots.find((s) => s.id === slotId)
        if (busy || loading || !canBook || !slot) return
        onBusyChange(true)
        setError('')
        try {
            const response = await apiFetch('/api/bookings', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ userId, entitlementId, slotId }),
            })
            const data = await response.json()
            if (!response.ok) throw Error(data.error || 'Réservation impossible.')
            onUpdated({
                ...entitlement,
                remaining: entitlement.remaining - 1,
                bookings: [
                    {
                        id: data.id,
                        course: entitlement.course,
                        startsAt: slot.startsAt,
                        endsAt: slot.endsAt,
                        status: 'BOOKED',
                        attendance: 'UNMARKED',
                        teacher: null,
                    },
                    ...entitlement.bookings,
                ],
            })
            onNotify('Séance réservée pour l’étudiant.')
            setOpen(false)
        } catch (error) {
            setError(error instanceof Error ? error.message : 'Réservation impossible.')
        } finally {
            onBusyChange(false)
        }
    }
    if (!open) {
        return (
            <button
                type="button"
                className="btn btn-medium"
                disabled={busy || !canBook}
                onClick={() => {
                    setSlotId('')
                    setSlots([])
                    setError('')
                    setLoading(true)
                    setOpen(true)
                }}
            >
                Réserver une séance pour {studentName}
            </button>
        )
    }

    return (
        <form className="student_credit_form" onSubmit={submit}>
            <h4>Réserver une séance</h4>
            <fieldset disabled={busy}>
                <label htmlFor="student-booking-slot">Date et heure de la séance</label>
                <select
                    id="student-booking-slot"
                    value={slotId}
                    onChange={(event) => setSlotId(event.target.value)}
                    required
                    disabled={loading || slots.length === 0}
                >
                    <option value="">{loading ? 'Chargement des créneaux…' : 'Choisir une date et une heure'}</option>
                    {slots.map((slot) => (
                        <option key={slot.id} value={slot.id}>
                            {dateLabel(slot.startsAt)} –{' '}
                            {new Date(slot.endsAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}{' '}
                            · {slot.places} place(s){slot.teacher ? ` · ${slot.teacher}` : ''}
                        </option>
                    ))}
                </select>
                {!loading && !error && slots.length === 0 && (
                    <p className="muted" role="status">
                        Aucune séance réservable pour ce cours et cet étudiant.
                    </p>
                )}
                <p className="muted">La réservation utilise une séance du solde de l’étudiant.</p>
                <div className="form_actions">
                    <button className="btn btn-medium" type="submit" disabled={loading || !canBook || !slotId}>
                        {busy ? 'Réservation…' : 'Réserver la séance'}
                    </button>
                    <button className="btn btn-medium secondary" type="button" onClick={() => setOpen(false)}>
                        Annuler
                    </button>
                </div>
            </fieldset>
            {error && <Toast message={error} variant="error" />}
        </form>
    )
}
