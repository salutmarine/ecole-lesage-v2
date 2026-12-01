'use client'

import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useRef, useState } from 'react'
import logo from '@/assets/logo-lesage.svg'
import { adminSections } from '@/lib/admin-navigation'
import { StudentNavigation } from '@/components/student-navigation'

export default function SiteHeader({
    firstName,
    onLogout,
    planningHref = '/',
    demoPath,
}: {
    firstName?: string
    onLogout?: () => void
    planningHref?: string
    demoPath?: string
}) {
    const pathname = usePathname()
    const path = demoPath ?? pathname
    const isAdmin = adminSections.some((section) => section.href === path)
    const rolePath = path?.split('?')[0]
    const isTeacher = rolePath === '/teacher'
    const isStudent = rolePath === '/student'
    const hasMobileMenu = isAdmin || isStudent
    const [openPath, setOpenPath] = useState<string | null>(null)
    const menuOpen = openPath === path
    const menuToggle = useRef<HTMLButtonElement>(null)
    function closeMenu() {
        setOpenPath(null)
        menuToggle.current?.focus()
    }
    const logout = onLogout ? (
        <button type="button" className="btn" onClick={onLogout}>Déconnecter</button>
    ) : (
        <form action="/api/auth/logout" method="post">
            <button type="submit" className="btn">Déconnecter</button>
        </form>
    )

    return (
        <header
            className="lesage-header"
            onKeyDown={(event) => {
                if (event.key !== 'Escape' || !menuOpen) return
                closeMenu()
            }}
        >
            <div className="header-top">
                <a className="lesage-wordmark" href={planningHref} aria-label="École Lesage — planning">
                    <Image src={logo} alt="" width={40} height={46} unoptimized />
                    <span>École Lesage</span>
                </a>
                {firstName && (
                    <div className={hasMobileMenu ? 'header-session header-session-desktop' : 'header-session'}>
                        {!isTeacher && <a className="header-greeting" href={planningHref}>Bonjour {firstName} !</a>}
                        {logout}
                    </div>
                )}
                {hasMobileMenu && (
                    <>
                        <button
                            type="button"
                            ref={menuToggle}
                            className="header-menu-toggle"
                            aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
                            aria-controls="header-mobile-menu"
                            aria-expanded={menuOpen}
                            onClick={() => setOpenPath(menuOpen ? null : path)}
                        >
                            <span className="header-menu-icon" aria-hidden="true">
                                <span />
                                <span />
                                <span />
                            </span>
                        </button>
                        <div className="header-mobile-menu" id="header-mobile-menu" hidden={!menuOpen}>
                            {isStudent ? (
                                <StudentNavigation onNavigate={closeMenu} />
                            ) : (
                                <nav aria-label="Navigation administrateur">
                                    {adminSections.map((section) => (
                                        <a
                                            key={section.id}
                                            className="nav_item"
                                            href={demoPath === undefined ? section.href : `#${section.href}`}
                                            aria-current={path === section.href ? 'page' : undefined}
                                            onClick={closeMenu}
                                        >
                                            {section.label}
                                        </a>
                                    ))}
                                </nav>
                            )}
                            {firstName && <div className="header-session">{logout}</div>}
                        </div>
                    </>
                )}
            </div>
            {hasMobileMenu && menuOpen && (
                <div className="header-menu-backdrop" aria-hidden="true" onClick={closeMenu} />
            )}
        </header>
    )
}
