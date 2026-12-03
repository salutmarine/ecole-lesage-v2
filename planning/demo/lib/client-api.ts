import { bookingDeadlineMessage } from '@/lib/booking-deadline'
import { adminRequest, calendarSlots, displayTeacher, hydrate } from './admin-store'
import { bookingCancellationHours, loadState, mutateBooking, saveState, validateSlot } from './store'

// This adapter never sends an HTTP request: existing UI components use browser-local data.
export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
    try {
        const url = new URL(input, 'https://demo.invalid')
        const state = hydrate(structuredClone(loadState()))
        const adminView = typeof window !== 'undefined' && window.location.hash.startsWith('#/admin/')
        let result: unknown
        if (url.pathname === '/api/slots') {
            const studentView = typeof window !== 'undefined' && window.location.hash.startsWith('#/student')
            result = calendarSlots(state, studentView).filter(
                (s) => s.startsAt.slice(0, 7) === url.searchParams.get('month'),
            )
        } else if (url.pathname === '/api/bookings/available-slots') {
            const booking = state.bookings.find((b) => b.id === url.searchParams.get('bookingId'))
            if (!booking) throw Error('Réservation introuvable.')
            if (!adminView) {
                const message = bookingDeadlineMessage(Date.parse(booking.date), bookingCancellationHours(state, booking))
                if (message) throw Error(message)
            }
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
            result = mutateBooking(state, init?.method ?? '', JSON.parse(String(init?.body ?? '{}')), adminView)
            saveState(state)
        } else {
            const response = await adminRequest(state, url, init)
            if (response instanceof Response) return response
            result = response
            if (init?.method && init.method !== 'GET') saveState(state)
        }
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
