import { WorkDayData } from '../types';

/**
 * 就業状況ページのDOMから勤怠データを抽出する
 */
export function parseWorkConditionPage(): WorkDayData[] {
    const days: WorkDayData[] = [];

    // すべての行を取得（各日のデータ行）
    const rows = document.querySelectorAll('.listWork__body .listWork__row');

    rows.forEach((row) => {
        try {
            // 日付を取得（例: "01(月)"）
            const dateCell = row.querySelector('.listWork__cell--date');
            const dateStr = dateCell?.textContent?.trim() || '';

            // 日を数値として抽出
            const dayMatch = dateStr.match(/^(\d{1,2})/);
            const dayOfMonth = dayMatch ? parseInt(dayMatch[1], 10) : 0;

            if (dayOfMonth === 0) return; // 日付が取得できない行はスキップ

            // 種別を取得（例: "通常出勤", "所定休日", "全休(フレックス休日)"）
            const typeCell = row.querySelector('.listWork__cell--workType');
            const type = typeCell?.textContent?.trim() || '';

            // 申請状況を取得（ボタンのテキスト）
            const statusButton = row.querySelector('.btnStatus');
            const status = statusButton?.textContent?.trim() || '';

            // プロジェクト工数合計を取得
            // 工数列から値を取得（複数の時間値がある場合、最後のものがプロジェクト工数合計）
            const hoursCells = row.querySelectorAll('.listWork__cell--time');
            let projectHours = '00:00';

            // 工数関連のセルを探す
            const projectCell = row.querySelector('.listWork__cell--projectTime');
            if (projectCell) {
                projectHours = projectCell.textContent?.trim() || '00:00';
            } else if (hoursCells.length > 0) {
                // フォールバック: 最後の時間セルを使用
                const lastCell = hoursCells[hoursCells.length - 1];
                projectHours = lastCell?.textContent?.trim() || '00:00';
            }

            days.push({
                dateStr,
                dayOfMonth,
                type,
                status,
                projectHours
            });
        } catch (e) {
            console.error('[Kintai Extension] Error parsing row:', e);
        }
    });

    return days;
}

/**
 * 日が未入力かどうかを判定する
 * @param day 勤怠日データ
 * @param today 今日の日付
 * @returns 未入力の場合true
 */
export function isIncomplete(day: WorkDayData, today: Date): boolean {
    // 本日以降は判定対象外
    if (day.dayOfMonth >= today.getDate()) {
        return false;
    }

    const isHolidayOrFullLeave =
        day.type.includes('休日') || day.type.includes('全休');

    const isApproved =
        day.status === '申請済' || day.status === '承認済';

    if (isHolidayOrFullLeave) {
        // 休日・全休: 申請済/承認済でなければ未入力
        return !isApproved;
    } else {
        // 通常日: 申請済/承認済でない、または工数00:00なら未入力
        return !isApproved || day.projectHours === '00:00';
    }
}

/**
 * 未入力日数をカウントする
 * @param days 勤怠日データ配列
 * @returns 未入力日数
 */
export function countIncompleteDays(days: WorkDayData[]): number {
    const today = new Date();
    return days.filter(day => isIncomplete(day, today)).length;
}
