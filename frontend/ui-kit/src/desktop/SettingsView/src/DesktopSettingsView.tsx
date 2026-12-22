import { useLayoutEffect, useRef, useState, type FC } from 'react';
import { AvatarCarousel } from '../../../common/AvatarCarousel/src';
import { ChevronLeft } from '../../../common/ChevronLeft/src';
import { SettingsChoice } from '../../../common/SettingsChoice/src';
import { SettingsIcon } from '../../../common/SettingsIcon/src';
import { SettingsMenu } from '../../../common/SettingsMenu/src';
import { Text } from '../../../common/Text/src';
import type { SettingsViewProps } from '../../../common/lib/settingsView';
import styles from './DesktopSettingsView.module.css';

export type DesktopSettingsViewProps = SettingsViewProps;

export const DesktopSettingsView: FC<DesktopSettingsViewProps> = ({
    title, backLabel, languageLabel, languageHint, languageOptions,
    languageChangePending, languageChangeError, locale, onLocaleChange, onBack, extraSections,
    profile, groups, activeSection, onSectionChange, logoutLabel, logoutPending, logoutError, onLogout,
}) => {
    const home = !activeSection;
    const root = useRef<HTMLDivElement>(null);
    const [scrolled, setScrolled] = useState(false);
    useLayoutEffect(() => { root.current?.scrollTo({ top: 0 }); }, [activeSection?.id]);
    return <div ref={root} className={styles.root} onScroll={event => setScrolled(event.currentTarget.scrollTop > 220)}>
        <div className={styles.frame}>
            <header className={styles.header} data-hero={home && Boolean(profile) || undefined} data-scrolled={scrolled || undefined}>
                <button type="button" className={styles.roundButton} onClick={onBack} aria-label={backLabel}>
                    <ChevronLeft width={24} height={24} />
                </button>
                <Text as="h1" className={styles.title}>{activeSection?.title ?? (scrolled && profile ? profile.displayName : title)}</Text>
                {home && profile?.onEdit ? <button type="button" className={styles.editButton} onClick={profile.onEdit}><Text>{profile.editLabel}</Text></button> : null}
            </header>
            {home && profile ? <div className={styles.hero}>
                <AvatarCarousel avatars={profile.avatars} name={profile.displayName} label={profile.photosLabel}
                    previousLabel={profile.previousPhotoLabel} nextLabel={profile.nextPhotoLabel} photoLabel={profile.photoPositionLabel}>
                    <Text as="h2" className={styles.name}>{profile.displayName}</Text>
                    {profile.username ? <Text as="p" className={styles.username}>@{profile.username}</Text> : null}
                </AvatarCarousel>
                {profile.onOpen ? <button type="button" className={styles.openProfile} onClick={profile.onOpen} aria-label={profile.displayName} /> : null}
            </div> : null}
            <div className={styles.content} key={activeSection?.id ?? 'home'}>
                {home && groups ? <>
                    {profile?.onEdit ? <button type="button" className={styles.changePhoto} onClick={profile.onEdit}>
                        <SettingsIcon name="camera" /><Text>{profile.changePhotoLabel}</Text>
                    </button> : null}
                    {groups.map((items, index) => <SettingsMenu key={index} items={items} onSelect={id => onSectionChange?.(id)} />)}
                    {onLogout ? <button type="button" className={styles.logout} disabled={logoutPending} onClick={onLogout} aria-busy={logoutPending}><Text>{logoutLabel}</Text></button> : null}
                    {logoutError ? <Text as="p" role="alert" className={styles.error}>{logoutError}</Text> : null}
                    {extraSections}
                </> : null}
                {activeSection?.id === 'language' || !groups ? <SettingsChoice label={languageLabel} hint={languageHint}
                    options={languageOptions} value={locale} onChange={onLocaleChange} pending={languageChangePending} error={languageChangeError} /> : null}
                {activeSection?.content}
                {!groups ? extraSections : null}
            </div>
        </div>
    </div>;
};
