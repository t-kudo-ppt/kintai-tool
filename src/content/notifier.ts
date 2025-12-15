/**
 * 打刻ページ用Content Script
 * 保存済みの勤怠データを読み込み、未入力が3日以上なら通知を表示する
 */

import { loadWorkData, isDismissedToday, saveDismissedInfo, getCurrentYearMonth } from '../utils/storage';
import { countIncompleteDays } from '../utils/parser';

const THRESHOLD_DAYS = 3;

/**
 * 通知バナーを作成して表示する
 */
function showNotification(incompleteDays: number): void {
    // 既存の通知があれば削除
    const existing = document.getElementById('kintai-notification');
    if (existing) {
        existing.remove();
    }

    // 通知バナーを作成
    const banner = document.createElement('div');
    banner.id = 'kintai-notification';
    banner.className = 'kintai-notification';

    const message = document.createElement('span');
    message.className = 'kintai-notification__message';
    message.textContent = `⚠️ 勤怠が${incompleteDays}日間入力されていません。入力してください。`;

    const closeButton = document.createElement('button');
    closeButton.className = 'kintai-notification__close';
    closeButton.textContent = '×';
    closeButton.setAttribute('aria-label', '閉じる');
    closeButton.addEventListener('click', async () => {
        banner.remove();
        // 今日は再表示しない
        await saveDismissedInfo({
            dismissedDate: new Date().toISOString().split('T')[0]
        });
    });

    banner.appendChild(message);
    banner.appendChild(closeButton);

    // ページ先頭に挿入
    document.body.insertBefore(banner, document.body.firstChild);
}

/**
 * メイン処理
 */
async function main(): Promise<void> {
    console.log('[Kintai Extension] Notifier script loaded');

    // 今日既に閉じていたら表示しない
    if (await isDismissedToday()) {
        console.log('[Kintai Extension] Notification dismissed today');
        return;
    }

    // 保存データを読み込み
    const data = await loadWorkData();

    if (!data) {
        console.log('[Kintai Extension] No saved data found');
        return;
    }

    // 当月のデータかチェック
    const currentYearMonth = getCurrentYearMonth();
    if (data.yearMonth !== currentYearMonth) {
        console.log('[Kintai Extension] Saved data is not current month:', data.yearMonth);
        return;
    }

    // 未入力日数をカウント
    const incompleteDays = countIncompleteDays(data.days);
    console.log('[Kintai Extension] Incomplete days:', incompleteDays);

    // 3日以上なら通知
    if (incompleteDays >= THRESHOLD_DAYS) {
        showNotification(incompleteDays);
    }
}

// 実行
main().catch(console.error);
