import type { AnchorHTMLAttributes } from 'react'

const demo = import.meta.env.MODE === 'demo'

export const router = {
    push(href: string) {
        if (demo) {
            window.location.hash = href
        } else if (href !== window.location.pathname + window.location.search) {
            window.history.pushState(null, '', href)
            window.dispatchEvent(new PopStateEvent('popstate'))
        }
    },
    refresh() {
        window.dispatchEvent(new Event('lesage:refresh'))
    },
}

export function useRouter() {
    return router
}

export default function Link({
    href,
    prefetch: _prefetch,
    onClick,
    ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; prefetch?: boolean }) {
    return (
        <a
            {...props}
            href={demo ? '#' + href : href}
            onClick={(event) => {
                onClick?.(event)
                if (
                    demo ||
                    event.defaultPrevented ||
                    event.button !== 0 ||
                    event.metaKey ||
                    event.altKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    (props.target && props.target !== '_self')
                )
                    return
                event.preventDefault()
                router.push(href)
            }}
        />
    )
}
