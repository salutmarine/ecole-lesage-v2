'use client'

import { createContext, useContext, useState, type ReactNode } from 'react'

type StudentView = 'planning' | 'reservations'
const StudentViewContext = createContext<{
    view: StudentView
    setView: (view: StudentView) => void
} | null>(null)

export function StudentNavigationProvider({ children }: { children: ReactNode }) {
    const [view, setView] = useState<StudentView>('planning')
    return <StudentViewContext.Provider value={{ view, setView }}>{children}</StudentViewContext.Provider>
}

export function useStudentView() {
    const context = useContext(StudentViewContext)
    if (!context) throw Error('Navigation étudiant indisponible.')
    return context
}

const views = [
    { id: 'planning', label: 'Planning' },
    { id: 'reservations', label: 'Mes réservations' },
] as const

export function StudentNavigation({ className, onNavigate }: { className?: string; onNavigate: () => void }) {
    const { view, setView } = useStudentView()
    return (
        <nav className={className} aria-label="Navigation étudiant">
            {views.map(({ id, label }) => (
                <button
                    key={id}
                    type="button"
                    className="nav_item"
                    aria-current={view === id ? 'page' : undefined}
                    aria-controls="student-content"
                    onClick={() => {
                        setView(id)
                        onNavigate()
                    }}
                >
                    {label}
                </button>
            ))}
        </nav>
    )
}
