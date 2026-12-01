import { useEffect, useState, type ComponentProps } from 'react'
import Login from '@/app/page'
import AdminDashboard from '@/app/admin/admin-dashboard'
import StudentDashboard from '@/app/student/student-dashboard'
import TeacherDashboard from '@/app/teacher/teacher-dashboard'
import SiteHeader from '@/components/site-header'
import Toast from '@/components/toast'
import { StudentNavigationProvider } from '@/components/student-navigation'
import { adminSections } from '@/lib/admin-navigation'
import { router } from '@/lib/navigation'

type Session = ComponentProps<typeof TeacherDashboard>['user'] & { role: 'ADMIN' | 'STUDENT' | 'TEACHER' }
type AdminData = Omit<ComponentProps<typeof AdminDashboard>, 'section'>
type StudentData = ComponentProps<typeof StudentDashboard>

const home = { ADMIN: '/admin/planning', STUDENT: '/student', TEACHER: '/teacher' }
const readLocation = () => window.location.pathname + window.location.search

async function load<T>(url: string, signal: AbortSignal): Promise<T> {
    const response = await fetch(url, { signal })
    if (!response.ok) throw Error(String(response.status))
    return response.json()
}

export default function App() {
    const [location, setLocation] = useState(readLocation)
    const [revision, setRevision] = useState(0)
    const [session, setSession] = useState<Session | null>()
    const [admin, setAdmin] = useState<AdminData>()
    const [student, setStudent] = useState<StudentData>()
    const [error, setError] = useState(false)
    const url = new URL(location, window.location.origin)
    const path = url.pathname.replace(/\/+$/, '') || '/'
    const section = adminSections.find((item) => item.href === path)?.id
    const role = section ? 'ADMIN' : path === '/student' ? 'STUDENT' : path === '/teacher' ? 'TEACHER' : null

    useEffect(() => {
        const navigate = () => setLocation(readLocation())
        const refresh = () => setRevision((value) => value + 1)
        window.addEventListener('popstate', navigate)
        window.addEventListener('lesage:refresh', refresh)
        return () => {
            window.removeEventListener('popstate', navigate)
            window.removeEventListener('lesage:refresh', refresh)
        }
    }, [])

    useEffect(() => {
        const redirect = path === '/login' ? '/' : ['/admin', '/admin/creneaux'].includes(path) ? home.ADMIN : null
        if (!redirect) return
        window.history.replaceState(null, '', redirect)
        setLocation(readLocation())
    }, [path])

    useEffect(() => {
        const controller = new AbortController()

        async function refresh() {
            setError(false)
            try {
                const user = await load<Session | null>('/api/auth/session', controller.signal)
                if (controller.signal.aborted) return
                setSession(user)
                if (!role) return
                if (user?.role !== role) {
                    router.push('/')
                    return
                }
                if (role === 'ADMIN') {
                    const data = await load<AdminData>('/api/admin/dashboard', controller.signal)
                    if (!controller.signal.aborted) setAdmin(data)
                } else if (role === 'STUDENT') {
                    const data = await load<StudentData>('/api/student/dashboard', controller.signal)
                    if (!controller.signal.aborted) setStudent(data)
                }
            } catch (error) {
                if (controller.signal.aborted) return
                if (error instanceof Error && error.message === '401') {
                    setSession(null)
                    router.push('/')
                } else {
                    setError(true)
                }
            }
        }

        void refresh()
        return () => controller.abort()
    }, [role, revision])

    return (
        <div className="app_shell app_shell_no_sidebar">
            <StudentNavigationProvider key={session?.id}>
                <div className="main_area">
                    <SiteHeader
                        path={path}
                        firstName={path === '/' || path === '/login' ? undefined : session?.firstName}
                        planningHref={session ? home[session.role] : '/'}
                    />
                    <main className="wrap">
                        {error && <Toast message="Impossible de charger le planning." />}
                        {path === '/' ? (
                            <Login error={url.searchParams.get('error') ?? undefined} />
                        ) : role && session?.role === role ? (
                            section && admin ? (
                                <AdminDashboard key={section} section={section} {...admin} />
                            ) : role === 'STUDENT' && student ? (
                                <StudentDashboard {...student} />
                            ) : role === 'TEACHER' ? (
                                <TeacherDashboard user={session} />
                            ) : (
                                !error && <p role="status">Chargement…</p>
                            )
                        ) : role && session === undefined ? (
                            !error && <p role="status">Chargement…</p>
                        ) : !role && !['/admin', '/admin/creneaux', '/login'].includes(path) ? (
                            <p>
                                Page introuvable. <a href="/">Retour à l’accueil</a>
                            </p>
                        ) : null}
                    </main>
                </div>
            </StudentNavigationProvider>
        </div>
    )
}
