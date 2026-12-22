import {
  loadSharedContentFromSupabase,
  loadSharedContentUpdatedAtFromSupabase,
  syncSharedContentToSupabase
} from '../utils/supabaseClient';

export interface UpdatesNotice {
  id: string;
  title: string;
  body: string;
  publishedAt: string;
  active: boolean;
}

export const UPDATES_CONTENT_KEY = 'bia_updates_notice';
export { shouldShowUpdatesNotice } from './updatesNoticeVisibility';

let cachedVersion: string | null | undefined;
let cachedNotice: UpdatesNotice | null = null;

export const loadUpdatesNotice = async (): Promise<UpdatesNotice | null> => {
  try {
    const version = await loadSharedContentUpdatedAtFromSupabase(UPDATES_CONTENT_KEY);
    if (version === cachedVersion) return cachedNotice;

    const notice = await loadSharedContentFromSupabase<UpdatesNotice>(UPDATES_CONTENT_KEY);
    cachedVersion = version;
    cachedNotice = notice;
    return notice;
  } catch (error) {
    console.error('Could not load platform updates:', error);
    return null;
  }
};

export const saveUpdatesNotice = (notice: UpdatesNotice) => syncSharedContentToSupabase(UPDATES_CONTENT_KEY, notice);
