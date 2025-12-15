/**
 * 勤怠日データの型定義
 */
export interface WorkDayData {
    /** 日付文字列 例: "01(月)" */
    dateStr: string;
    /** 日 (1-31) */
    dayOfMonth: number;
    /** 種別 例: "全休(フレックス休日)", "通常出勤", "所定休日" */
    type: string;
    /** 申請状況 例: "申請済", "承認済", "入力" */
    status: string;
    /** プロジェクト工数合計 例: "00:00", "08:00" */
    projectHours: string;
}

/**
 * 保存データの型定義
 */
export interface StoredWorkData {
    /** 年月 例: "2024-12" */
    yearMonth: string;
    /** 勤怠日データ配列 */
    days: WorkDayData[];
    /** 保存日時 */
    savedAt: string;
}

/**
 * 通知非表示情報
 */
export interface DismissedInfo {
    /** 非表示にした日付 例: "2024-12-13" */
    dismissedDate: string;
}
