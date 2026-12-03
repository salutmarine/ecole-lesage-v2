import { useEffect, useState } from 'react'
import StudentDashboard from '@/app/student/student-dashboard'
import AdminDashboard from '@/app/admin/admin-dashboard'
import TeacherDashboard from '@/app/teacher/teacher-dashboard'
import SiteHeader from '@/components/site-header'
import { StudentNavigationProvider } from '@/components/student-navigation'
import Login from '@/app/page'
import { adminSections } from '@/lib/admin-navigation'
import { adminProps, teacherProps, hydrate, displayTeacher } from '@/demo/lib/admin-store'
import { bookingCancellationHours, loadState, saveState, remaining, demoStudentId, type State } from '@/demo/lib/store'
import { importShowcasePurchases, SHOWCASE_COMMERCE_KEY } from '@/demo/lib/showcase-purchases'
import { router } from '@/lib/navigation'
export default function Demo() {
    const [state, setState] = useState<State | null>(null)
    const [route, setRoute] = useState('/')
    const [loginError, setLoginError] = useState<string>()
    const [purchaseTarget, setPurchaseTarget] = useState<{ slotId?: string; entitlementId?: string }>({})
    useEffect(() => {
        function update() {
            setRoute(window.location.hash.slice(1) || '/')
            const next = structuredClone(hydrate(loadState()))
            try {
                const query = new URLSearchParams(window.location.search)
                const target = importShowcasePurchases(
                    next,
                    JSON.parse(localStorage.getItem(SHOWCASE_COMMERCE_KEY) || 'null'),
                    query.get('showcaseOrder'),
                )
                if (target.studentId)
                    setPurchaseTarget({ ...target, slotId: query.get('showcaseSlot') || target.slotId })
                saveState(next)
            } catch {
                /* Keep the existing demo usable when browser storage is unavailable. */
            }
            setState(next)
        }
        update()
        window.addEventListener('hashchange', update)
        window.addEventListener('lesage:refresh', update)
        return () => {
            window.removeEventListener('hashchange', update)
            window.removeEventListener('lesage:refresh', update)
        }
    }, [])
    const isLogin = route === '/' || route === '/login'
    const view = route.startsWith('/student') ? 'student' : route.startsWith('/teacher') ? 'teacher' : 'admin'
    const section = adminSections.find((s) => s.href === route)?.id ?? 'planning'
    const studentId = state ? demoStudentId(state) : ''
    const student = state?.people?.find((person) => person.id === studentId)
    const teacher = state ? teacherProps(state).user : null
    return (
        <div className="app_shell app_shell_no_sidebar">
            <StudentNavigationProvider key={isLogin ? 'login' : view}>
                <div className="main_area">
                    <SiteHeader
                        path={route}
                        demo
                        firstName={
                            !isLogin
                                ? view === 'student'
                                    ? student?.firstName
                                    : view === 'teacher'
                                      ? teacher?.firstName
                                      : 'Administrateur'
                                : undefined
                        }
                        planningHref={
                            isLogin
                                ? '#/'
                                : view === 'student'
                                  ? '#/student'
                                  : view === 'teacher'
                                    ? '#/teacher'
                                    : '#/admin/planning'
                        }
                        onLogout={() => router.push('/')}
                    />
                    <main className="wrap">
                        {isLogin ? (
                            <Login
                                error={loginError}
                                onSubmit={(event) => {
                                    event.preventDefault()
                                    const login = String(new FormData(event.currentTarget).get('login') ?? '')
                                        .trim()
                                        .toLowerCase()
                                        .normalize('NFD')
                                        .replace(/[\u0300-\u036f]/g, '')
                                    const destinations = new Map([
                                        ['admin', '/admin/planning'],
                                        ['prof', '/teacher'],
                                        ['etudiant', '/student'],
                                    ])
                                    const destination = destinations.get(login)
                                    setLoginError(destination ? undefined : 'login')
                                    if (destination) router.push(destination)
                                }}
                            />
                        ) : !state ? (
                            <p role="status">Chargement…</p>
                        ) : view === 'student' ? (
                            <StudentDashboard
                                key={'student'}
                                initialSlot={state.slots.find(
                                    (slot) => !slot.hiddenFromStudents && slot.id === purchaseTarget.slotId,
                                )}
                                initialEntitlementId={purchaseTarget.entitlementId}
                                entitlements={remaining(state)
                                    .filter((e) => (e.userId ?? studentId) === studentId)
                                    .map((e) => ({
                                        ...e,
                                        level: hydrate(state).courses.find((course) => course.id === e.courseId)?.level,
                                    }))}
                                bookings={state.bookings
                                    .filter(
                                        (b) =>
                                            (state.entitlements.find((e) => e.id === b.entitlementId)?.userId ??
                                                studentId) === studentId &&
                                            !state.slots.some(
                                                (slot) => slot.id === b.slotId && slot.hiddenFromStudents,
                                            ),
                                    )
                                    .map((booking) => ({
                                        ...booking,
                                        cancellationHours: bookingCancellationHours(state, booking),
                                        teacher: displayTeacher(state, booking.teacher),
                                    }))}
                            />
                        ) : view === 'teacher' ? (
                            <TeacherDashboard key={route} {...teacherProps(state, route.includes('view=past'))} />
                        ) : (
                            <AdminDashboard key={section} section={section} {...adminProps(state)} />
                        )}
                    </main>
                </div>
            </StudentNavigationProvider>
        </div>
    )
}
