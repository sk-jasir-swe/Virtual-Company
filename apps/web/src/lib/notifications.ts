export type DesktopNotificationState = 'supported-default' | 'granted' | 'denied' | 'unsupported';

let desktopAlertsPaused = false;

export function setDesktopAlertsPaused(paused: boolean): void {
  desktopAlertsPaused = paused;
}

export function isDesktopAlertsPaused(): boolean {
  return desktopAlertsPaused;
}

export function getDesktopNotificationState(): DesktopNotificationState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'supported-default';
}

export async function requestDesktopNotifications(): Promise<DesktopNotificationState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const res = await Notification.requestPermission();
    if (res === 'granted') return 'granted';
    if (res === 'denied') return 'denied';
    return 'supported-default';
  } catch {
    return 'denied';
  }
}

export function notifyDesktop(params: {
  title: string;
  body?: string;
  tag?: string;
  onlyWhenUnfocused?: boolean;
}): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (desktopAlertsPaused) return;
  if (Notification.permission !== 'granted') return;

  const onlyUnfocused = params.onlyWhenUnfocused ?? true;
  if (onlyUnfocused && !document.hidden && document.hasFocus()) {
    return;
  }

  try {
    const n = new Notification(params.title, {
      body: params.body,
      tag: params.tag,
      silent: false,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    setTimeout(() => n.close(), 7000);
  } catch {
    // Some browsers restrict Notification construction in background contexts
  }
}
