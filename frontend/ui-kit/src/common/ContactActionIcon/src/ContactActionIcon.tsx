export interface ContactActionIconProps { kind: 'group' | 'contact' | 'compose'; size?: number }
export function ContactActionIcon({ kind, size = 25 }: ContactActionIconProps) {
    return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {kind === 'compose' ? <path d="M14 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-9M10 14l1-4L20 1l3 3-9 9-4 1Z" /> : <>
            <circle cx="9" cy="7" r="3.5" /><path d="M2 21v-3a7 7 0 0 1 14 0v3" />
            {kind === 'group' ? <path d="M16 3a3.5 3.5 0 0 1 0 7m3 11v-3a7 7 0 0 0-3-5.7" /> : <path d="M20 5v8m-4-4h8" />}
        </>}
    </svg>;
}
