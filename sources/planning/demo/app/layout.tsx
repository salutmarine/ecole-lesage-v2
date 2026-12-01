import '@/assets/globals.scss'
import icon from '@/assets/icon.svg'
export const metadata = {
    title: 'École Lesage — Démo du planning',
    description:
        'Démonstration autonome du planning de cours. Réservations fictives conservées uniquement dans votre navigateur.',
    icons: { icon: { url: icon.src, type: 'image/svg+xml' } },
}
export default function Layout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="fr">
            <body>{children}</body>
        </html>
    )
}
