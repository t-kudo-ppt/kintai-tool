/**
 * オプション画面
 */

import {
    clearHistory,
    getEligibleEntries,
    getLearnedCandidates,
    ignoreRemark,
    LEARNING_RULES,
    loadHistory,
    normalizeHistory,
    REMARKS_HISTORY_KEY,
    RemarksHistory,
    restoreRemark,
    saveHistory,
} from '../shared/remarksHistory';
import {
    createSettingsExport,
    DEFAULT_SETTINGS,
    FeatureFlags,
    isValidWidth,
    loadSettings,
    normalizeSettings,
    parseImportedSettings,
    saveSettings,
    Settings,
    SETTINGS_KEY,
} from '../shared/settings';

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const form = byId<HTMLFormElement>('settings-form');
const status = byId<HTMLSpanElement>('status');
const resetButton = byId<HTMLButtonElement>('reset');
const learnedList = byId<HTMLDivElement>('learned-list');
const ignoredWrap = byId<HTMLDivElement>('ignored-wrap');
const ignoredList = byId<HTMLDivElement>('ignored-list');
const clearHistoryButton = byId<HTMLButtonElement>('clear-history');
const exportButton = byId<HTMLButtonElement>('export');
const importButton = byId<HTMLButtonElement>('import');
const importFile = byId<HTMLInputElement>('import-file');
const shareStatus = byId<HTMLSpanElement>('share-status');

const FEATURE_KEYS = Object.keys(DEFAULT_SETTINGS.features) as (keyof FeatureFlags)[];

/** 保存済みの設定（学習候補の表示判定に使用） */
let savedSettings: Settings = DEFAULT_SETTINGS;
let latestHistory: RemarksHistory = { categories: {}, ignored: {} };
/** フォームに未保存の変更があるか */
let dirty = false;

const field = <T extends HTMLElement>(name: string): T => form.elements.namedItem(name) as unknown as T;
const toLines = (text: string): string[] => text.split(/\r?\n/).map(v => v.trim()).filter(v => v.length > 0);
const pad2 = (n: number): string => String(n).padStart(2, '0');
const formatDate = (ms: number): string => {
    const d = new Date(ms);
    return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
};

/** 使用日は最新の数日分しか保持しないため、上限に達したら「N 日以上」と表示 */
const formatDayCount = (count: number): string =>
    count >= LEARNING_RULES.maxDaysKept ? `${LEARNING_RULES.maxDaysKept} 日以上` : `${count} 日`;

const el = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    props: Partial<HTMLElementTagNameMap[K]> = {},
    children: (Node | string)[] = []
): HTMLElementTagNameMap[K] => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
};

const flash = (target: HTMLElement, message: string, ms = 3000): void => {
    target.textContent = message;
    window.setTimeout(() => {
        if (target.textContent === message) target.textContent = '';
    }, ms);
};

// =====================================================================
// 設定フォーム
// =====================================================================

const render = (s: Settings): void => {
    FEATURE_KEYS.forEach(key => {
        field<HTMLInputElement>(key).checked = s.features[key];
    });
    field<HTMLInputElement>('dialogWidth').value = s.dialogWidth;
    field<HTMLTextAreaElement>('excludeProjects').value = s.excludeProjects.join('\n');
    field<HTMLInputElement>('mismatchColor').value = s.mismatchColor;
    field<HTMLInputElement>('officeColor').value = s.officeColor;
    field<HTMLTextAreaElement>('officeMarks').value = s.officeMarks.join('\n');
    field<HTMLTextAreaElement>('suggestions').value = s.suggestions.join('\n');
    widthInput.setCustomValidity('');
    syncSubOptions();
};

/** 学習は④の一部なので、④が OFF のときは選べないようにする（値は保持） */
const syncSubOptions = (): void => {
    field<HTMLInputElement>('remarksLearning').disabled = !field<HTMLInputElement>('remarksAutocomplete').checked;
};
field<HTMLInputElement>('remarksAutocomplete').addEventListener('change', syncSubOptions);

const collect = (): Settings => {
    const features = { ...DEFAULT_SETTINGS.features };
    FEATURE_KEYS.forEach(key => {
        features[key] = field<HTMLInputElement>(key).checked;
    });
    return {
        features,
        dialogWidth: field<HTMLInputElement>('dialogWidth').value.trim(),
        excludeProjects: toLines(field<HTMLTextAreaElement>('excludeProjects').value),
        mismatchColor: field<HTMLInputElement>('mismatchColor').value,
        officeColor: field<HTMLInputElement>('officeColor').value,
        officeMarks: toLines(field<HTMLTextAreaElement>('officeMarks').value),
        suggestions: toLines(field<HTMLTextAreaElement>('suggestions').value),
    };
};

const widthInput = field<HTMLInputElement>('dialogWidth');
widthInput.addEventListener('input', () => {
    widthInput.setCustomValidity(isValidWidth(widthInput.value.trim()) ? '' : '例: 1400px / 90vw / 95% の形式で入力してください');
});

form.addEventListener('input', () => {
    dirty = true;
});

form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    await saveSettings(collect());
    dirty = false;
    flash(status, '保存しました。開いている miteras の画面にも反映されます。');
});

resetButton.addEventListener('click', () => {
    render(DEFAULT_SETTINGS);
    dirty = true;
    flash(status, '初期値を表示しました。「保存」で確定します。');
});

// =====================================================================
// 学習した備考
// =====================================================================

/** 学習データを最新の状態から変更して保存（画面は onChanged で再描画） */
const updateHistory = async (mutate: (history: RemarksHistory) => void): Promise<void> => {
    const history = await loadHistory();
    mutate(history);
    await saveHistory(history);
};

const renderHistory = (history: RemarksHistory): void => {
    latestHistory = history;
    const now = Date.now();
    const fixed = savedSettings.suggestions;

    // 候補に出る条件を満たした備考（カテゴリ名順）
    const groups = Object.keys(history.categories)
        .sort((a, b) => a.localeCompare(b, 'ja'))
        .map(category => ({
            category,
            entries: getEligibleEntries(history, category, now),
            shown: new Set(getLearnedCandidates(history, category, now, fixed)),
        }))
        .filter(group => group.entries.length > 0);

    learnedList.replaceChildren(
        ...(groups.length === 0
            ? [el('p', { className: 'empty' }, ['候補に出ている学習済みの備考はまだありません。'])]
            : groups.map(({ category, entries, shown }) =>
                  el('div', { className: 'category' }, [
                      el('h3', {}, [category]),
                      el(
                          'ul',
                          { className: 'remark-list' },
                          entries.map(entry => {
                              const remark = shown.has(entry.text)
                                  ? ''
                                  : fixed.includes(entry.text)
                                    ? '・固定の候補と同じため非表示'
                                    : '・上限 5 件を超えたため非表示';
                              const button = el('button', { type: 'button', textContent: '候補から外す' });
                              button.addEventListener('click', () => {
                                  updateHistory(h => ignoreRemark(h, category, entry.text)).catch(console.error);
                              });
                              return el('li', { className: shown.has(entry.text) ? '' : 'muted' }, [
                                  el('span', { className: 'text' }, [entry.text]),
                                  el('small', {}, [`${formatDayCount(entry.days.length)}・最終 ${formatDate(entry.lastUsed)}${remark}`]),
                                  button,
                              ]);
                          })
                      ),
                  ])
              )),
    );

    const ignoredGroups = Object.entries(history.ignored).sort(([a], [b]) => a.localeCompare(b, 'ja'));
    ignoredWrap.hidden = ignoredGroups.length === 0;
    ignoredList.replaceChildren(
        ...ignoredGroups.map(([category, texts]) =>
            el('div', { className: 'category' }, [
                el('h3', {}, [category]),
                el(
                    'ul',
                    { className: 'remark-list' },
                    texts.map(text => {
                        const button = el('button', { type: 'button', textContent: '戻す' });
                        button.addEventListener('click', () => {
                            updateHistory(h => restoreRemark(h, category, text)).catch(console.error);
                        });
                        return el('li', {}, [el('span', { className: 'text' }, [text]), button]);
                    })
                ),
            ])
        )
    );
};

clearHistoryButton.addEventListener('click', () => {
    if (!window.confirm('学習した備考と「候補から外した備考」をすべて削除します。よろしいですか？')) return;
    clearHistory().catch(console.error);
});

// =====================================================================
// エクスポート・インポート
// =====================================================================

exportButton.addEventListener('click', async () => {
    const settings = await loadSettings();
    const now = new Date();
    const payload = createSettingsExport(settings, now.toISOString());
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = el('a', {
        href: url,
        download: `miteras-tool-settings-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}.json`,
    });
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    flash(
        shareStatus,
        dirty
            ? '保存済みの設定をエクスポートしました（画面上の未保存の変更は含まれていません）。'
            : '設定をエクスポートしました。',
        6000
    );
});

importButton.addEventListener('click', () => importFile.click());

importFile.addEventListener('change', async () => {
    const file = importFile.files?.[0];
    importFile.value = ''; // 同じファイルを続けて選べるようにする
    if (!file) return;
    try {
        const settings = parseImportedSettings(await file.text());
        if (!window.confirm(`「${file.name}」の内容で現在の設定を上書きします。よろしいですか？`)) return;
        await saveSettings(settings);
        render(settings);
        dirty = false;
        flash(shareStatus, 'インポートしました。開いている miteras の画面にも反映されます。', 6000);
    } catch (e) {
        flash(shareStatus, `インポートできませんでした: ${e instanceof Error ? e.message : String(e)}`, 8000);
    }
});

// =====================================================================
// 初期化・他画面での変更の反映
// =====================================================================

chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync' && changes[SETTINGS_KEY]) {
        // フォームは書き換えない（未保存の入力を消さないため）。候補表示の判定だけ更新
        savedSettings = normalizeSettings(changes[SETTINGS_KEY].newValue);
        renderHistory(latestHistory);
    }
    if (area === 'local' && changes[REMARKS_HISTORY_KEY]) {
        renderHistory(normalizeHistory(changes[REMARKS_HISTORY_KEY].newValue));
    }
});

Promise.all([loadSettings(), loadHistory()])
    .then(([settings, history]) => {
        savedSettings = settings;
        render(settings);
        renderHistory(history);
    })
    .catch(console.error);
