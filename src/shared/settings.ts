/**
 * 拡張機能の設定（chrome.storage.sync に保存）
 */

export const SETTINGS_KEY = 'settings';

export interface FeatureFlags {
    /** ① 日次詳細ダイアログの幅・列幅を調整 */
    dialogLayout: boolean;
    /** ② 不要なプロジェクトを選択肢から除外 */
    removeProjects: boolean;
    /** ③ 勤務時間とプロジェクト時間の不一致行・出社ありセルを色付け */
    highlight: boolean;
    /** ④ 備考のオートコンプリート */
    remarksAutocomplete: boolean;
    /** ④ 保存した備考を中カテゴリごとに学習して候補に追加 */
    remarksLearning: boolean;
    /** ⑤ 「出退勤時間再取得」ボタン */
    reloadClockTimes: boolean;
    /** ⑥ 「時間調整」ボタン */
    adjustWorktime: boolean;
}

export interface Settings {
    features: FeatureFlags;
    /** ダイアログの幅（例: 1400px, 90vw） */
    dialogWidth: string;
    /** 除外するプロジェクト名（部分一致） */
    excludeProjects: string[];
    /** 備考のオートコンプリート候補 */
    suggestions: string[];
    /** 勤務時間とプロジェクト時間が不一致の行の色 */
    mismatchColor: string;
    /** 出社ありセルの色 */
    officeColor: string;
    /** 色付けする出社状況の表示文字列（完全一致） */
    officeMarks: string[];
}

export const DEFAULT_SETTINGS: Settings = {
    features: {
        dialogLayout: true,
        removeProjects: true,
        highlight: true,
        remarksAutocomplete: true,
        remarksLearning: true,
        reloadClockTimes: true,
        adjustWorktime: true,
    },
    dialogWidth: '1400px',
    excludeProjects: [],
    suggestions: [
        '1on1',
        'EITA0006_個人学習_Udemy_01_クラウドコンピューティング',
        '目標設定',
        'SSOLキックオフ',
        '部会',
        '社員総会',
        'グループ内施策',
    ],
    mismatchColor: '#FFD700',
    officeColor: '#DDFFDD',
    officeMarks: ['出社往復', '出社片道'],
};

/** miteras の表示変更前の初期値（保存済み設定にこの値が残っていたら新しい初期値に置き換える） */
const LEGACY_OFFICE_MARKS = ['出往在無', '出片在無'];

const WIDTH_PATTERN = /^\d+(\.\d+)?(px|%|vw|em|rem)$/;
const COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const toStringList = (value: unknown, fallback: string[]): string[] => {
    if (!Array.isArray(value)) return [...fallback];
    return value
        .filter((v): v is string => typeof v === 'string')
        .map(v => v.trim())
        .filter(v => v.length > 0);
};

const pick = <T>(value: unknown, isValid: (v: unknown) => boolean, fallback: T): T =>
    isValid(value) ? (value as T) : fallback;

/** 旧初期値のまま保存されていた場合は、現在の表示に合わせた初期値に置き換える */
const migrateOfficeMarks = (marks: string[]): string[] => {
    const isLegacy =
        marks.length === LEGACY_OFFICE_MARKS.length && LEGACY_OFFICE_MARKS.every(mark => marks.includes(mark));
    return isLegacy ? [...DEFAULT_SETTINGS.officeMarks] : marks;
};

/**
 * 保存値をデフォルト値とマージし、不正な値はデフォルトに戻す
 */
export const normalizeSettings = (raw: unknown): Settings => {
    const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<Record<keyof Settings, unknown>>;
    const rawFeatures = (src.features && typeof src.features === 'object' ? src.features : {}) as Record<string, unknown>;

    const features = { ...DEFAULT_SETTINGS.features };
    (Object.keys(features) as (keyof FeatureFlags)[]).forEach(key => {
        if (typeof rawFeatures[key] === 'boolean') features[key] = rawFeatures[key] as boolean;
    });

    return {
        features,
        dialogWidth: pick(src.dialogWidth, v => typeof v === 'string' && WIDTH_PATTERN.test(v), DEFAULT_SETTINGS.dialogWidth),
        excludeProjects: toStringList(src.excludeProjects, DEFAULT_SETTINGS.excludeProjects),
        suggestions: toStringList(src.suggestions, DEFAULT_SETTINGS.suggestions),
        mismatchColor: pick(src.mismatchColor, v => typeof v === 'string' && COLOR_PATTERN.test(v), DEFAULT_SETTINGS.mismatchColor),
        officeColor: pick(src.officeColor, v => typeof v === 'string' && COLOR_PATTERN.test(v), DEFAULT_SETTINGS.officeColor),
        officeMarks: migrateOfficeMarks(toStringList(src.officeMarks, DEFAULT_SETTINGS.officeMarks)),
    };
};

export const isValidWidth = (value: string): boolean => WIDTH_PATTERN.test(value);

// ---- エクスポート・インポート ----

export const EXPORT_FORMAT = 'miteras-tool-settings';
export const EXPORT_VERSION = 1;

export interface SettingsExport {
    format: typeof EXPORT_FORMAT;
    version: number;
    exportedAt: string;
    settings: Settings;
}

export const createSettingsExport = (settings: Settings, exportedAt: string): SettingsExport => ({
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt,
    settings: normalizeSettings(settings),
});

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);

/**
 * インポートした JSON テキストを設定に変換する
 * エクスポート形式（{ format, settings }）と、設定オブジェクトそのものの両方を受け付ける。
 * @throws 読み込めない・設定ファイルではない場合
 */
export const parseImportedSettings = (text: string): Settings => {
    let data: unknown;
    try {
        data = JSON.parse(text);
    } catch {
        throw new Error('JSON として読み込めませんでした。');
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('設定ファイルの形式が正しくありません。');
    }
    const record = data as Record<string, unknown>;
    const body = record.format === EXPORT_FORMAT ? record.settings : record;
    if (!body || typeof body !== 'object' || Array.isArray(body) || !SETTING_KEYS.some(key => key in body)) {
        throw new Error('miteras ハックツールの設定ファイルではありません。');
    }
    return normalizeSettings(body);
};

export const loadSettings = async (): Promise<Settings> => {
    const stored = await chrome.storage.sync.get(SETTINGS_KEY);
    return normalizeSettings(stored[SETTINGS_KEY]);
};

export const saveSettings = async (settings: Settings): Promise<void> => {
    await chrome.storage.sync.set({ [SETTINGS_KEY]: normalizeSettings(settings) });
};
