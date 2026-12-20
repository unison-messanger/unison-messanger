function getLinkPathname(link: string): string {
  return link.split(/[?#]/, 1)[0] || '/';
}

export function isOptionActive(pathname: string, link: string): boolean {
  const optionPath = getLinkPathname(link);
  if (optionPath === '/contacts' && pathname.startsWith('/friends/')) return true;

  if (optionPath === '/') {
    return pathname === '/' || pathname.startsWith('/chats');
  }

  return pathname === optionPath || pathname.startsWith(`${optionPath}/`);
}
