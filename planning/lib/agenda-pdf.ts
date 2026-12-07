import { formatCourseName } from './course-name.js'
import { PDFDocument, StandardFonts, rgb, type PDFPage, type PDFFont } from 'pdf-lib'
import fontkit from '@pdf-lib/fontkit'
import { parisDate } from './agenda-period.js'
import { attendanceDate, attendanceTime } from './student-attendance.js'

type AgendaSession = {
    startsAt: Date
    endsAt: Date
    blocked: boolean
    students: { firstName: string; lastName: string; course: string; teacher: string | null }[]
}
const ink = rgb(0.09, 0.09, 0.09),
    muted = rgb(0.37, 0.37, 0.37),
    line = rgb(0.85, 0.85, 0.85)
const agendaDate = new Intl.DateTimeFormat('fr-FR', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris',
})
const labelDate = (value: string) => agendaDate.format(new Date(`${value}T12:00:00Z`))
const agendaTime = new Intl.DateTimeFormat('fr-FR', {
    timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit',
})
function wrap(text: string, font: PDFFont, size: number, width: number) {
    const lines: string[] = []
    let current = ''
    for (const word of text.replace(/[\r\n\t]/g, ' ').split(/\s+/)) {
        if (!word) continue
        const candidate = current ? `${current} ${word}` : word
        if (font.widthOfTextAtSize(candidate, size) <= width) {
            current = candidate
            continue
        }
        if (current) lines.push(current)
        current = ''
        for (const character of word) {
            if (current && font.widthOfTextAtSize(current + character, size) > width) {
                lines.push(current)
                current = ''
            }
            current += character
        }
    }
    if (current) lines.push(current)
    return lines.length ? lines : ['—']
}
type LesagePdfAssets = {
    bodyFont: Uint8Array | ArrayBuffer
    headingFont: Uint8Array | ArrayBuffer
    logoSvg: string
}

const width = 595.28
const height = 841.89
const margin = 42
const contentWidth = width - 2 * margin
const top = height - margin

async function createDocument(title: string, assets: LesagePdfAssets) {
    const logoPath = assets.logoSvg.match(/<path\b[^>]*\sd="([^"]+)"/)?.[1]
    if (!logoPath) throw Error('Logo École Lesage indisponible.')

    const document = await PDFDocument.create()
    document.registerFontkit(fontkit)
    const font = await document.embedFont(assets.bodyFont, {
        // Subsetting this CFF font corrupts glyph mappings in PDF readers.
        subset: false,
    })
    const heading = await document.embedFont(assets.headingFont, { subset: true })
    const dateFont = await document.embedFont(StandardFonts.Helvetica)
    document.setAuthor('École Lesage')
    document.setTitle(`${title} — École Lesage`)

    function addPage(first = false) {
        const page = document.addPage([width, height])
        page.drawRectangle({ x: 0, y: 0, width, height, color: rgb(1, 1, 1) })
        page.drawSvgPath(logoPath!, { x: margin, y: top, scale: 0.9, color: ink })
        page.drawText('École Lesage', { x: margin + 39, y: top - 23, font: heading, size: 19, color: ink })

        const size = first ? 24 : 16
        const titleY = top - 38 * 0.9 - (first ? 75 : 28) - size
        let y = titleY
        for (const row of wrap(title, heading, size, contentWidth)) {
            page.drawText(row, { x: margin, y, size, font: heading, color: ink })
            y -= size + 5
        }
        return { page, y: y - 12 }
    }

    async function save() {
        const pages = document.getPages()
        const generated = attendanceDate.format(new Date())
        pages.forEach((page, index) => {
            page.drawText(`Édité le ${generated} · Page ${index + 1} / ${pages.length}`, {
                x: margin,
                y: 24,
                font: dateFont,
                size: 8,
                color: muted,
            })
        })
        return document.save()
    }

    return { document, font, heading, addPage, save }
}

function separator(page: PDFPage, y: number) {
    page.drawLine({
        start: { x: margin, y },
        end: { x: width - margin, y },
        color: line,
        thickness: 0.5,
    })
}

function arrow(page: PDFPage, y: number) {
    page.drawSvgPath('M0 9h26M18 1l8 8-8 8', {
        x: margin,
        y: y + 8,
        scale: 0.55,
        borderColor: ink,
        borderWidth: 1,
    })
}

export async function createAgendaPdf(
    sessions: AgendaSession[],
    period: { firstDay: string; lastDay: string },
    mode: 'day' | 'week',
    assets: LesagePdfAssets,
) {
    const date = labelDate(period.firstDay)
    const periodLabel = mode === 'week' ? `du ${date} au ${labelDate(period.lastDay)}` : date
    const title = mode === 'week'
        ? `Agenda de la semaine : ${periodLabel}`
        : `Agenda de la journée : ${date}`
    const { document, font, heading, addPage: addBrandedPage, save } = await createDocument(title, assets)
    document.setSubject(periodLabel)
    let page!: PDFPage,
        y = 0

    function addPage(first = false) {
        ({ page, y } = addBrandedPage(first))
        y -= 18
    }
    function ensure(space: number) {
        if (y - space < 48) addPage()
    }
    function text(value: string, size = 10, color = ink, face = font, indent = 0) {
        for (const row of wrap(value, face, size, contentWidth - indent)) {
            ensure(size + 7)
            page.drawText(row, { x: margin + indent, y, size, font: face, color })
            y -= size + 5
        }
    }
    addPage(true)
    if (!sessions.length) text('Aucune séance planifiée sur cette période.')
    let lastDay = mode === 'day' ? period.firstDay : ''
    const columns = [110, 100, 170, contentWidth - 380]
    function tableHeader() {
        ensure(30)
        let x = margin
        for (const [index, title] of ['Nom', 'Prénom', 'Nom du cours', 'Professeur'].entries()) {
            page.drawText(title, { x: x + 4, y: y - 13, font, size: 9, color: muted })
            x += columns[index]
        }
        y -= 22
        separator(page, y + 4)
    }
    for (const session of sessions) {
        const day = parisDate(session.startsAt)
        ensure(125)
        if (lastDay !== day) {
            text(labelDate(day), 18, ink, heading)
            y -= 7
            lastDay = day
        }
        const sessionTitle = `Séance de ${agendaTime.format(session.startsAt)} à ${agendaTime.format(session.endsAt)}`
        arrow(page, y)
        text(sessionTitle, 16, ink, heading, 23)
        if (session.blocked) text('Créneau bloqué', 10, muted)
        if (!session.students.length) {
            text('Aucun étudiant inscrit.', 9, muted)
            y -= 36
            continue
        }
        tableHeader()
        for (const student of session.students) {
            const cells = [
                student.lastName.toLocaleUpperCase('fr-FR'),
                student.firstName,
                formatCourseName(student.course),
                student.teacher ?? 'Non attribué',
            ].map((value, index) => wrap(value, font, 9, columns[index] - 8))
            const rowHeight = Math.max(...cells.map((cell) => cell.length)) * 13 + 12
            if (y - rowHeight < 48) {
                addPage()
                text(`${labelDate(day)} · ${sessionTitle} (suite)`, 12, ink, heading)
                tableHeader()
            }
            let x = margin
            cells.forEach((rows, index) => {
                rows.forEach((row, number) =>
                    page.drawText(row, { x: x + 4, y: y - 13 - number * 13, font, size: 9, color: ink }),
                )
                x += columns[index]
            })
            y -= rowHeight
            separator(page, y)
        }
        y -= 36
    }
    return save()
}

export async function createAttendancePdf(
    student: { firstName: string; lastName: string },
    course: string,
    sessions: { startsAt: Date; endsAt: Date }[],
    assets: LesagePdfAssets,
) {
    const { font, heading, addPage: addBrandedPage, save } = await createDocument('Feuille d’émargement', assets)
    const studentName = `${student.firstName} ${student.lastName.toLocaleUpperCase('fr-FR')}`
    const fieldValueSize = 12
    let page!: PDFPage
    let y = 0

    function text(value: string, size: number, color = ink, face = font) {
        for (const row of wrap(value, face, size, contentWidth)) {
            page.drawText(row, { x: margin, y, size, font: face, color })
            y -= size + 5
        }
    }

    function field(label: string, value: string) {
        text(label, 10)
        y -= 7.5
        text(value, fieldValueSize, muted)
        separator(page, y + 2)
        y -= 18
    }

    function addPage(first = false) {
        ({ page, y } = addBrandedPage(first))
    }

    addPage(true)
    field('Étudiant', studentName)
    field('Cours', formatCourseName(course))
    text('Séances effectuées', 10)
    y -= 7.5

    for (const session of sessions) {
        const dates = `${attendanceDate.format(session.startsAt)} - ${attendanceTime.format(session.startsAt)} à ${attendanceTime.format(session.endsAt)}`
        if (y - 36 < margin) addPage()
        arrow(page, y)
        // Use the font's glyph advances so PDF viewers don't space the date's digits at full width.
        let x = margin + 23
        for (const character of dates) {
            if (character !== ' ') page.drawText(character, { x, y, font, size: fieldValueSize, color: muted })
            x += font.widthOfTextAtSize(character, fieldValueSize)
        }
        y -= 22
    }
    if (sessions.length) {
        const statement = `Je soussigné(e) ${studentName} atteste avoir assisté aux séances figurant sur cette feuille d’émargement.`
        const attestationGap = 75
        const attestationSize = 18
        const signatureGap = 22.5
        const statementLines = wrap(statement, font, 10, contentWidth).length
        const attestationSpace = attestationGap + attestationSize + 5 + statementLines * 15 + 8 + 30 + signatureGap + 60
        if (y - attestationSpace < margin) addPage()
        y -= attestationGap
        text('Attestation de l’étudiant', attestationSize, ink, heading)
        text(statement, 10)
        y -= 8
        text('Date : ____________________', 10)
        y -= signatureGap
        text('Signature de l’étudiant', 10)
        page.drawRectangle({ x: margin, y: y - 60, width: 250, height: 60, borderColor: line, borderWidth: 1 })
    } else {
        text('Aucune séance avec présence confirmée.', 11)
    }
    return save()
}
