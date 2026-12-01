import { readFile } from 'node:fs/promises'

export function readPdfFont() {
    return readFile(new URL('../../assets/fonts/NotoSansJP-Regular.otf', import.meta.url))
}
