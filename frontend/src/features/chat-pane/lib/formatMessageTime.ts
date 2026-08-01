export function formatMessageTime(isoDate: string): string {
  return new Date(isoDate).toLocaleTimeString(undefined, {
      hour: '2-digit',
      minute: '2-digit',
  });
}