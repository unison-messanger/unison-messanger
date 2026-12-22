export interface ContactItem {
    id: string;
    name: string;
    detail: string;
    avatarSrc?: string | null;
}
export interface ContactGroup { letter: string; contacts: ContactItem[] }
export interface ContactFlowLabels {
    compose: string; contactTitle: string; newContact: string; createGroup: string; group: string;
    next: string; create: string; save: string; back: string; close: string;
    search: string; inviteSearch: string; contactSearch: string; contactHint: string;
    contactsOnly: string; groupName: string; members: string; remove: string;
    retry: string; findContacts: string; empty: string; loading: string;
}
export interface ContactsViewProps {
    mode: 'contacts' | 'newContact';
    query: string;
    groups: ContactGroup[];
    selectedId?: string;
    pending: boolean;
    loading: boolean;
    status?: string;
    error?: string | null;
    labels: ContactFlowLabels;
    onQueryChange: (value: string) => void;
    onBack: () => void;
    onNewContact: () => void;
    onCreateGroup: () => void;
    onSelect: (id: string) => void;
    onRemove: (id: string) => void;
    onSave: () => void;
    onRetry: () => void;
}
export interface GroupCreateViewProps {
    step: 'members' | 'details';
    query: string;
    name: string;
    groups: ContactGroup[];
    selected: ContactItem[];
    count: string;
    memberLimit: number;
    canContinue: boolean;
    pending: boolean;
    loading: boolean;
    status?: string;
    error?: string | null;
    labels: ContactFlowLabels;
    onQueryChange: (value: string) => void;
    onNameChange: (value: string) => void;
    onToggle: (id: string) => void;
    onBack: () => void;
    onClose: () => void;
    onContinue: () => void;
    onRetry: () => void;
    onFindContacts: () => void;
}
