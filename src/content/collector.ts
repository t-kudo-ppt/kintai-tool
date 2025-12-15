/**
 * 就業状況ページ用Content Script
 * ページ表示時に勤怠データを収集し、chrome.storage.localに保存する
 */

import { parseWorkConditionPage } from '../utils/parser';
import { saveWorkData, getCurrentYearMonth } from '../utils/storage';
import { StoredWorkData } from '../types';

/**
 * ページから年月を取得する
 * デフォルトは現在の年月を使用
 */
function getDisplayedYearMonth(): string {
    // ページ上の年月表示を取得（例: "2024年12月"）
    const monthDisplay = document.querySelector('.monthPager__current');
    if (monthDisplay) {
        const text = monthDisplay.textContent?.trim() || '';
        const match = text.match(/(\d{4})年(\d{1,2})月/);
        if (match) {
            const year = match[1];
            const month = match[2].padStart(2, '0');
            return `${year}-${month}`;
        }
    }
    return getCurrentYearMonth();
}

/**
 * データを収集して保存する
 */
async function collectAndSave(): Promise<void> {
    console.log('[Kintai Extension] Collecting work data...');

    const yearMonth = getDisplayedYearMonth();
    const currentYearMonth = getCurrentYearMonth();

    // 当月のデータのみ保存（前月以前のデータは対象外）
    if (yearMonth !== currentYearMonth) {
        console.log('[Kintai Extension] Not current month, skipping save:', yearMonth);
        return;
    }

    const days = parseWorkConditionPage();

    if (days.length === 0) {
        console.log('[Kintai Extension] No data found');
        return;
    }

    const data: StoredWorkData = {
        yearMonth,
        days,
        savedAt: new Date().toISOString()
    };

    await saveWorkData(data);
    console.log('[Kintai Extension] Saved', days.length, 'days for', yearMonth);
}

/**
 * DOMの読み込み完了を待つ（MutationObserver使用）
 */
function waitForContent(): Promise<void> {
    return new Promise((resolve) => {
        // 既にコンテンツが存在する場合は即座に完了
        const rows = document.querySelectorAll('.listWork__body .listWork__row');
        if (rows.length > 0) {
            console.log('[Kintai Extension] Content already present');
            resolve();
            return;
        }

        // MutationObserverでDOM変更を監視
        const observer = new MutationObserver((mutations, obs) => {
            const rows = document.querySelectorAll('.listWork__body .listWork__row');
            if (rows.length > 0) {
                console.log('[Kintai Extension] Content detected via MutationObserver');
                obs.disconnect();
                resolve();
            }
        });

        // body全体を監視（子要素の追加を検知）
        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        // タイムアウト（10秒）- フォールバック
        setTimeout(() => {
            observer.disconnect();
            console.log('[Kintai Extension] Timeout reached');
            resolve();
        }, 10000);
    });
}

/**
 * メイン処理
 */
async function main(): Promise<void> {
    console.log('[Kintai Extension] Collector script loaded');

    await waitForContent();
    await collectAndSave();
}

// 実行
main().catch(console.error);
