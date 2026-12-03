import { readFile } from 'node:fs/promises'

export function readPdfFont() {
    return readFile(new URL('../../assets/fonts/NotoSansJP-Regular.otf', import.meta.url))
}

export async function readAttendancePdfAssets() {
    const [bodyFont, headingFont, logoSvg] = await Promise.all([
        readPdfFont(),
        readFile(new URL('../../assets/fonts/BodoniModa-Regular.ttf', import.meta.url)),
        readFile(new URL('../../assets/logo-lesage.svg', import.meta.url), 'utf8'),
    ])
    return { bodyFont, headingFont, logoSvg }
}
