import { useEffect, useId, useRef, useState } from 'react'

type Confirmation = {
    message: string
    actionLabel: string
}

function ConfirmationDialog({
    message,
    actionLabel,
    onDecision,
}: Confirmation & { onDecision: (confirmed: boolean) => void }) {
    const dialog = useRef<HTMLDialogElement>(null)
    const messageId = useId()

    useEffect(() => {
        const element = dialog.current
        if (element && !element.open) element.showModal()
    }, [])

    function finish(confirmed: boolean) {
        dialog.current?.close()
        onDecision(confirmed)
    }

    return (
        <dialog
            ref={dialog}
            className="confirmation_dialog"
            role="alertdialog"
            aria-label="Confirmation"
            aria-describedby={messageId}
            onCancel={(event) => {
                event.preventDefault()
                finish(false)
            }}
            onClick={(event) => {
                if (event.target === event.currentTarget) finish(false)
            }}
        >
            <div className="confirmation_content">
                <div className="confirmation_message">
                    <svg className="toast_icon" width="22" height="22" viewBox="0 0 24 24" fill="none"
                        stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="m12 3 10 18H2L12 3Z" />
                        <path d="M12 9v5m0 3h.01" />
                    </svg>
                    <p id={messageId}>{message}</p>
                </div>
                <div className="form_actions">
                    <button className="btn btn-medium secondary" type="button" autoFocus onClick={() => finish(false)}>
                        Annuler
                    </button>
                    <button className="btn btn-medium danger" type="button" onClick={() => finish(true)}>
                        {actionLabel}
                    </button>
                </div>
            </div>
        </dialog>
    )
}

export function useConfirmation() {
    const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
    const pending = useRef<((confirmed: boolean) => void) | null>(null)

    useEffect(() => () => {
        pending.current?.(false)
        pending.current = null
    }, [])

    function askConfirmation(message: string, actionLabel: string) {
        if (pending.current) return Promise.resolve(false)
        return new Promise<boolean>((resolve) => {
            pending.current = resolve
            setConfirmation({ message, actionLabel })
        })
    }

    const confirmationDialog = confirmation && (
        <ConfirmationDialog
            {...confirmation}
            onDecision={(confirmed) => {
                const resolve = pending.current
                pending.current = null
                setConfirmation(null)
                resolve?.(confirmed)
            }}
        />
    )

    return { askConfirmation, confirmationDialog }
}
