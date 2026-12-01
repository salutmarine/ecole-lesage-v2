import { z } from 'zod'

export const noteMaxLength = 2000
export const noteBookingId = z.string().min(1)
export const createStudentNote = z.object({
    bookingId: noteBookingId,
    text: z.string().trim().min(1).max(noteMaxLength),
})

export type StudentNote = {
    id: string
    authorName: string
    text: string
    createdAt: string
}
