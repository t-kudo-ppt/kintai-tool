import { StoredWorkData, DismissedInfo } from '../types';

const STORAGE_KEY = 'kintai_work_data';
const DISMISSED_KEY = 'kintai_dismissed';

/**
 * 勤怠データを保存する
 */
export async function saveWorkData(data: StoredWorkData): Promise<void> {
    await chrome.storage.local.set({ [STORAGE_KEY]: data });
    console.log('[Kintai Extension] Work data saved:', data.yearMonth);
}

/**
 * 勤怠データを読み込む
 */
export async function loadWorkData(): Promise<StoredWorkData | null> {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    return result[STORAGE_KEY] || null;
}

/**
 * 通知を非表示にした情報を保存する
 */
export async function saveDismissedInfo(info: DismissedInfo): Promise<void> {
    await chrome.storage.local.set({ [DISMISSED_KEY]: info });
}

/**
 * 通知が非表示かどうかを確認する
 */
export async function isDismissedToday(): Promise<boolean> {
    const result = await chrome.storage.local.get(DISMISSED_KEY);
    const info: DismissedInfo | undefined = result[DISMISSED_KEY];

    if (!info) return false;

    const today = new Date().toISOString().split('T')[0];
    return info.dismissedDate === today;
}

/**
 * 現在の年月を取得する（YYYY-MM形式）
 */
export function getCurrentYearMonth(): string {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}`;
}
