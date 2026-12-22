import type { UpdatesNotice } from './updatesNotice';

export const claimPlatformNotice = (userId: string, notice: UpdatesNotice | null): boolean => {
  if (!userId || !notice?.active || !notice.id) return false;
  const key = `bia_platform_notice_seen_${userId}`;
  if (localStorage.getItem(key) === notice.id) return false;
  localStorage.setItem(key, notice.id);
  return true;
};

export const shouldShowUpdatesNotice = (userId: string, notice: UpdatesNotice | null): boolean => {
  if (!userId || !notice?.active || !notice.id) return false;
  const sessionKey = `bia_new_session_${userId}_${notice.id}`;
  const countKey = `bia_new_views_${userId}_${notice.id}`;
  try {
    const sessionState = sessionStorage.getItem(sessionKey);
    if (sessionState) return sessionState === 'show';

    if (Number(localStorage.getItem(countKey) || 0) >= 1) {
      sessionStorage.setItem(sessionKey, 'hide');
      return false;
    }
    localStorage.setItem(countKey, '1');
    sessionStorage.setItem(sessionKey, 'show');
    return true;
  } catch (error) {
    console.error('Could not restore platform update visibility:', error);
    return false;
  }
};
