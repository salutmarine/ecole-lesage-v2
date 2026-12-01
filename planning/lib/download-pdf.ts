import { apiFetch } from '@/lib/client-api'

export async function downloadPdf(endpoint: string, filename: string) {
    const response = await apiFetch(endpoint, { cache: 'no-store' })
    if (!response.ok) {
        const data = await response.json().catch(() => null)
        throw Error(data?.error || 'Export impossible.')
    }
    const url = URL.createObjectURL(await response.blob())
    const link = document.createElement('a')
    link.href = url
    link.download = response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? filename
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
