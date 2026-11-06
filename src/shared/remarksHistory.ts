/**
 * 備考の学習履歴（chrome.storage.local に保存。個人のデータなのでエクスポート対象外）
 *
 * - 中カテゴリごとに、保存した備考と「使った日付」を記録する
 * - 2 日以上で使った備考だけを候補にする（1 回きりの備考や打ち間違いは出さない）
 * - 候補はカテゴリごとに最大 5 件。30 日使わなかった備考は削除する
 * - 「候補から外す」とした備考は ignored に入り、以後は学習も表示もしない
 */

export const REMARKS_HISTORY_KEY = 'remarksHistory';

export const LEARNING_RULES = {
    /** 候補に出すのに必要な使用日数 */
    minDays: 2,
    /** カテゴリごとの候補の最大件数 */
    maxCandidates: 5,
    /** この日数使わなかった備考は削除 */
    expireDays: 30,
    /** 記録しておく使用日の数（minDays 以上あればよい） */
    maxDaysKept: 5,
    /** カテゴリごとに保持する備考の最大数（候補に満たないものも含む） */
    maxEntriesPerCategory: 30,
    /** カテゴリごとの「候補から外す」の最大数 */
    maxIgnoredPerCategory: 50,
    /** これより長い備考は学習しない */
    maxTextLength: 100,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_PATTERN = /^\d{4}\/\d{2}\/\d{2}$/;

export interface RemarkEntry {
    text: string;
    /** 使用した日付（yyyy/MM/dd、昇順） */
    days: string[];
    /** 最後に使用（保存）した時刻（ms） */
    lastUsed: number;
}

export interface RemarksHistory {
    /** 中カテゴリ名 → 備考 */
    categories: Record<string, RemarkEntry[]>;
    /** 中カテゴリ名 → 候補から外した備考 */
    ignored: Record<string, string[]>;
}

export const emptyHistory = (): RemarksHistory => ({ categories: {}, ignored: {} });

export const isValidDay = (day: string): boolean => DAY_PATTERN.test(day);

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** 保存値を検証し、壊れた部分は捨てる */
export const normalizeHistory = (raw: unknown): RemarksHistory => {
    const history = emptyHistory();
    if (!isRecord(raw)) return history;

    if (isRecord(raw.categories)) {
        for (const [category, entries] of Object.entries(raw.categories)) {
            if (!category || !Array.isArray(entries)) continue;
            const valid = entries
                .filter(isRecord)
                .filter(e => typeof e.text === 'string' && e.text.trim() && typeof e.lastUsed === 'number' && Array.isArray(e.days))
                .map(e => ({
                    text: (e.text as string).trim(),
                    days: (e.days as unknown[]).filter((d): d is string => typeof d === 'string' && isValidDay(d)),
                    lastUsed: e.lastUsed as number,
                }));
            if (valid.length) history.categories[category] = valid;
        }
    }
    if (isRecord(raw.ignored)) {
        for (const [category, texts] of Object.entries(raw.ignored)) {
            if (!category || !Array.isArray(texts)) continue;
            const valid = texts.filter((t): t is string => typeof t === 'string' && !!t.trim());
            if (valid.length) history.ignored[category] = valid;
        }
    }
    return history;
};

const isIgnored = (history: RemarksHistory, category: string, text: string): boolean =>
    history.ignored[category]?.includes(text) ?? false;

const isExpired = (entry: RemarkEntry, now: number): boolean =>
    entry.lastUsed < now - LEARNING_RULES.expireDays * DAY_MS;

/** 期限切れの備考と空のカテゴリを取り除く（破壊的変更） */
export const pruneHistory = (history: RemarksHistory, now: number): void => {
    for (const [category, entries] of Object.entries(history.categories)) {
        const alive = entries.filter(e => !isExpired(e, now));
        if (alive.length) history.categories[category] = alive;
        else delete history.categories[category];
    }
};

/**
 * 備考の使用を記録する（破壊的変更）
 * @returns 記録した場合 true（対象外の値・候補から外した備考は false）
 */
export const recordRemark = (
    history: RemarksHistory,
    category: string,
    rawText: string,
    day: string,
    now: number
): boolean => {
    const text = rawText.trim();
    if (!category || !text || text.length > LEARNING_RULES.maxTextLength || !isValidDay(day)) return false;
    if (isIgnored(history, category, text)) return false;

    const entries = (history.categories[category] ??= []);
    let entry = entries.find(e => e.text === text);
    if (!entry) {
        entry = { text, days: [], lastUsed: now };
        entries.push(entry);
    } else if (isExpired(entry, now)) {
        // 期限切れの備考は新規扱い（古い使用日を数えない）
        entry.days = [];
    }
    if (!entry.days.includes(day)) {
        entry.days = [...entry.days, day].sort().slice(-LEARNING_RULES.maxDaysKept);
    }
    entry.lastUsed = Math.max(entry.lastUsed, now);

    // 保持数を超えたら、最後に使ったのが古いものから捨てる
    if (entries.length > LEARNING_RULES.maxEntriesPerCategory) {
        entries.sort((a, b) => b.lastUsed - a.lastUsed);
        entries.length = LEARNING_RULES.maxEntriesPerCategory;
    }
    return true;
};

/** 候補に出す条件を満たす備考（新しく使った順） */
export const getEligibleEntries = (history: RemarksHistory, category: string, now: number): RemarkEntry[] =>
    (history.categories[category] ?? [])
        .filter(e => e.days.length >= LEARNING_RULES.minDays && !isExpired(e, now) && !isIgnored(history, category, e.text))
        .sort((a, b) => b.lastUsed - a.lastUsed || b.days.length - a.days.length);

/**
 * カテゴリの学習済み候補（固定候補と重複するものは除く）
 */
export const getLearnedCandidates = (
    history: RemarksHistory,
    category: string,
    now: number,
    exclude: readonly string[]
): string[] =>
    getEligibleEntries(history, category, now)
        .filter(e => !exclude.includes(e.text))
        .slice(0, LEARNING_RULES.maxCandidates)
        .map(e => e.text);

/** 候補から外す（以後は学習もしない。破壊的変更） */
export const ignoreRemark = (history: RemarksHistory, category: string, text: string): void => {
    const list = (history.ignored[category] ??= []);
    if (!list.includes(text)) list.push(text);
    if (list.length > LEARNING_RULES.maxIgnoredPerCategory) list.splice(0, list.length - LEARNING_RULES.maxIgnoredPerCategory);
};

/** 「候補から外す」を取り消す（破壊的変更） */
export const restoreRemark = (history: RemarksHistory, category: string, text: string): void => {
    const list = history.ignored[category];
    if (!list) return;
    const rest = list.filter(t => t !== text);
    if (rest.length) history.ignored[category] = rest;
    else delete history.ignored[category];
};

export const loadHistory = async (): Promise<RemarksHistory> => {
    const stored = await chrome.storage.local.get(REMARKS_HISTORY_KEY);
    return normalizeHistory(stored[REMARKS_HISTORY_KEY]);
};

export const saveHistory = async (history: RemarksHistory): Promise<void> => {
    await chrome.storage.local.set({ [REMARKS_HISTORY_KEY]: history });
};

export const clearHistory = async (): Promise<void> => {
    await chrome.storage.local.remove(REMARKS_HISTORY_KEY);
};
