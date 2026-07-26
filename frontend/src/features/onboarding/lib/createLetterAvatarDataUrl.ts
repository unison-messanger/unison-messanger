const AVATAR_SIZE = 256;

export interface AvatarGradient {
    from: string;
    to: string;
}

export function createRandomAvatarGradient(): AvatarGradient {
    const hue = Math.floor(Math.random() * 360);
    const hueShift = 25 + Math.floor(Math.random() * 55);

    return {
        from: `hsl(${hue} 62% 52%)`,
        to: `hsl(${(hue + hueShift) % 360} 58% 38%)`,
    };
}

function getInitial(value: string): string {
    const trimmed = value.trim();

    if (!trimmed) {
        return '';
    }

    return trimmed.charAt(0).toLocaleUpperCase();
}

export function getAvatarInitials(firstName: string, lastName = ''): string {
    const firstInitial = getInitial(firstName);
    const lastInitial = getInitial(lastName);

    return `${firstInitial}${lastInitial}`;
}

export function createLetterAvatarDataUrl(
    firstName: string,
    lastName: string,
    gradient: AvatarGradient,
): string {
    const initials = getAvatarInitials(firstName, lastName) || '?';
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;

    const context = canvas.getContext('2d');

    if (!context) {
        throw new Error('Canvas is not available');
    }

    const fill = context.createLinearGradient(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    fill.addColorStop(0, gradient.from);
    fill.addColorStop(1, gradient.to);
    context.fillStyle = fill;
    context.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);

    const fontSize =
        initials.length > 1 ? Math.round(AVATAR_SIZE * 0.34) : Math.round(AVATAR_SIZE * 0.42);

    context.fillStyle = '#ffffff';
    context.font = `600 ${fontSize}px system-ui, sans-serif`;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(initials, AVATAR_SIZE / 2, AVATAR_SIZE / 2 + AVATAR_SIZE * 0.02);

    return canvas.toDataURL('image/png');
}
