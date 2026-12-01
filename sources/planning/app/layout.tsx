import '@/assets/globals.scss'
import icon from '@/assets/icon.svg'
import { sessionUser } from '@/lib/auth'
import SiteHeader from '@/components/site-header'
import { StudentNavigationProvider } from '@/components/student-navigation'

export const metadata = {
    title: 'Planning Ecole Lesage',
    description: 'Liste des cours et des réservations',
    icons: { icon: { url: icon.src, type: 'image/svg+xml' } },
}

export default async function Layout({ children }: { children: React.ReactNode }) {
    const user = await sessionUser()

    return (
        <html lang="fr">
            <body>
                <div className="app_shell app_shell_no_sidebar">
                    <StudentNavigationProvider key={user?.id}>
                        <div className="main_area">
                            <SiteHeader firstName={user?.firstName} planningHref={user?.role === 'ADMIN' ? '/admin/planning' : user?.role === 'TEACHER' ? '/teacher' : '/student'} />
                            <main className="wrap">{children}</main>
                        </div>
                    </StudentNavigationProvider>
                </div>
            </body>
        </html>
    )
}
