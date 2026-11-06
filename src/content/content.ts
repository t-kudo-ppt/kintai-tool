/**
 * 就業状況ページ（/work-condition）用 content script
 *
 * 旧 Tampermonkey スクリプト「勤怠システム(miteras)ハックツールまとめ_v1.3」の移植。
 * ① ダイアログ幅・列幅の調整
 * ② 不要なプロジェクトの除外
 * ③ 勤務時間とプロジェクト時間の不一致行・出社ありセルの色付け
 * ④ 備考のオートコンプリート
 * ⑤ 出退勤時間再取得ボタン
 * ⑥ 時間調整ボタン
 */

import { LOG_PREFIX, RECALC_WORKTIME_EVENT } from '../shared/constants';
import { loadSettings, normalizeSettings, Settings, SETTINGS_KEY } from '../shared/settings';

// ---- 拡張機能が DOM に付与する要素の識別子 ----
const STYLE_ID = 'miteras-tool-style';
const DATALIST_ID = 'miteras-tool-remarks';
const RELOAD_BUTTON_ID = 'miteras-tool-reload-clock';
const ADJUST_BUTTON_CLASS = 'miteras-tool-adjust-button';
const MISMATCH_CLASS = 'miteras-tool-mismatch';
const OFFICE_CLASS = 'miteras-tool-office';

// ---- miteras 側の DOM ----
const SELECTOR = {
    dialog: '#daily-detail-body',
    projectOption: '.project-select option',
    monthRow: '.table01__row',
    remarksInput: '.formsTxtBox.formsTxtBox--S.task-project-remarks',
    clockArea: '.align-right.u_w22.form-group',
    dialogDate: '.modalAction__date--MD',
    workTimeIn: '#work-time-in',
    workTimeOut: '#work-time-out',
    taskRow: 'tr.tasks-div.form-group',
    taskTemplate: '#task-template',
    taskWorktime: 'input.task-project-worktime',
    taskClearButton: '.task-clear-button',
    totalWorktime: '#total-worktime',
} as const;

/** 月次一覧の列インデックス（0 始まり） */
const COLUMN = {
    clockIn: 7,
    clockOut: 8,
    workHours: 16,
    projectHours: 17,
    workStyle: 18,
} as const;

/**
 * ダイアログ内タスク表（見出し表と各行の表）の列幅
 * 列構成: タスク名 | 大・中・小カテゴリ | 工数(分) | 工数(時分) | 備考 | ボタン
 * u_w* は miteras 全体で使われる汎用クラスのため、必ずタスク表の中に限定して適用する。
 * 合計 100% にしないと、自動レイアウトでボタン列が潰れて文字が縦に折り返す。
 */
const TASK_TABLE = '#daily-detail-body :is(.modalAction__PJTable02, .modalAction__PJTable02Head)';
const TASK_COLUMN_RULES: [selector: string, declarations: string][] = [
    ['.u_w12', 'width: 6% !important;'], // タスク名
    ['.u_w18', 'width: 12% !important;'], // 大・中・小カテゴリ（×3）
    ['.u_w5', 'width: 5% !important;'], // 工数(分)
    ['.u_w8:not(:last-child)', 'width: 8% !important;'], // 工数(時分)
    ['.u_w15', 'width: 35% !important;'], // 備考
    ['.u_w8:last-child', 'width: 10% !important; white-space: nowrap;'], // 時間調整・クリアボタン（横並び）
];

const OBSERVER_CONFIG: MutationObserverInit = {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ['disabled'],
};

let settings: Settings;
let observer: MutationObserver | null = null;
let passScheduled = false;

const cellText = (el: Element | undefined): string => (el as HTMLElement | undefined)?.innerText?.trim() ?? '';

// =====================================================================
// ① ダイアログ幅・列幅 / ③ 色付け用のスタイル
// =====================================================================

const buildCss = (s: Settings): string => {
    const rules: string[] = [];
    if (s.features.dialogLayout) {
        rules.push(`${SELECTOR.dialog} { width: ${s.dialogWidth} !important; max-width: ${s.dialogWidth} !important; }`);
        TASK_COLUMN_RULES.forEach(([selector, declarations]) => {
            rules.push(`${TASK_TABLE} ${selector} { ${declarations} }`);
        });
    }
    if (s.features.highlight) {
        rules.push(`.${MISMATCH_CLASS} > * { background-color: ${s.mismatchColor} !important; }`);
        rules.push(`.${OFFICE_CLASS} { background-color: ${s.officeColor} !important; }`);
    }
    return rules.join('\n');
};

const applyStyle = (): void => {
    let style = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
        style = document.createElement('style');
        style.id = STYLE_ID;
        (document.head ?? document.documentElement).appendChild(style);
    }
    style.textContent = buildCss(settings);
};

// =====================================================================
// ② 不要なプロジェクトの除外
// =====================================================================

const removeExcludedProjects = (): void => {
    const targets = settings.excludeProjects;
    if (targets.length === 0) return;
    document.querySelectorAll<HTMLOptionElement>(SELECTOR.projectOption).forEach(option => {
        const label = option.textContent ?? '';
        if (targets.some(t => label.includes(t))) option.remove();
    });
};

// =====================================================================
// ③ 不一致行・出社ありセルの色付け
// =====================================================================

const highlightRows = (): void => {
    document.querySelectorAll<HTMLElement>(SELECTOR.monthRow).forEach(row => {
        const cells = row.children;
        if (cells.length <= COLUMN.workStyle) return;

        const workHours = cellText(cells[COLUMN.workHours]);
        const projectHours = cellText(cells[COLUMN.projectHours]);
        row.classList.toggle(MISMATCH_CLASS, workHours !== '00:00' && workHours !== projectHours);

        const workStyle = cellText(cells[COLUMN.workStyle]);
        cells[COLUMN.workStyle].classList.toggle(OFFICE_CLASS, settings.officeMarks.includes(workStyle));
    });
};

// =====================================================================
// ④ 備考のオートコンプリート
// =====================================================================

const ensureDatalist = (): void => {
    let datalist = document.getElementById(DATALIST_ID) as HTMLDataListElement | null;
    if (!datalist) {
        datalist = document.createElement('datalist');
        datalist.id = DATALIST_ID;
        document.body.appendChild(datalist);
    }
    const key = JSON.stringify(settings.suggestions);
    if (datalist.dataset.key === key) return;
    datalist.replaceChildren(
        ...settings.suggestions.map(value => {
            const option = document.createElement('option');
            option.value = value;
            return option;
        })
    );
    datalist.dataset.key = key;
};

const attachAutocomplete = (): void => {
    ensureDatalist();
    document.querySelectorAll<HTMLInputElement>(SELECTOR.remarksInput).forEach(input => {
        if (input.getAttribute('list') !== DATALIST_ID) input.setAttribute('list', DATALIST_ID);
    });
};

// =====================================================================
// ⑤ 出退勤時間再取得ボタン
//    ダイアログの出社・退社欄は id が重複していて扱いづらいため、
//    親画面の月次一覧から当日の打刻時間を取得して上書きする。
// =====================================================================

const requestWorktimeRecalc = (): void => {
    // miteras の関数はページワールドにしかないため page-bridge.js に依頼する
    document.dispatchEvent(new CustomEvent(RECALC_WORKTIME_EVENT));
};

const reloadClockTimes = (): void => {
    const dateText = document.querySelector(SELECTOR.dialogDate)?.textContent ?? '';
    const day = parseInt(dateText.split('/')[1] ?? '', 10);
    const row = Number.isNaN(day) ? undefined : document.querySelectorAll(SELECTOR.monthRow)[day - 1];
    const timeIn = document.querySelector<HTMLInputElement>(SELECTOR.workTimeIn);
    const timeOut = document.querySelector<HTMLInputElement>(SELECTOR.workTimeOut);
    if (!row || !timeIn || !timeOut) {
        console.warn(LOG_PREFIX, '出退勤時間を取得できませんでした', { dateText, day });
        return;
    }
    timeIn.value = cellText(row.children[COLUMN.clockIn]);
    timeOut.value = cellText(row.children[COLUMN.clockOut]);
    requestWorktimeRecalc();
};

const addReloadClockButton = (): void => {
    if (document.getElementById(RELOAD_BUTTON_ID)) return;
    const target = document.querySelector(SELECTOR.clockArea);
    if (!target) return;

    const button = document.createElement('button');
    button.type = 'button'; // フォーム送信を防ぐ
    button.id = RELOAD_BUTTON_ID;
    button.textContent = '出退勤時間再取得';
    button.classList.add('btn', 'btnAction', 'btnAction--S', 'u_maL7', 'char2');
    button.addEventListener('click', reloadClockTimes);
    target.appendChild(button);
};

// =====================================================================
// ⑥ 時間調整ボタン
//    「実働時間 −（他タスクの工数合計）」をそのタスクの工数に設定する。
// =====================================================================

const parseNumber = (text: string): number => {
    const match = text.match(/\d+(?:\.\d+)?/);
    return match ? parseFloat(match[0]) : 0;
};

const getTaskRows = (): HTMLElement[] =>
    Array.from(document.querySelectorAll<HTMLElement>(SELECTOR.taskRow)).filter(
        row => !row.closest(SELECTOR.taskTemplate)
    );

const getRowWorktime = (row: Element): number =>
    parseFloat(row.querySelector<HTMLInputElement>(SELECTOR.taskWorktime)?.value ?? '') || 0;

const adjustWorktime = (row: HTMLElement): void => {
    const input = row.querySelector<HTMLInputElement>(SELECTOR.taskWorktime);
    if (!input) return;

    const totalWorktime = parseNumber(document.querySelector<HTMLElement>(SELECTOR.totalWorktime)?.innerText ?? '');
    const otherTasks = getTaskRows()
        .filter(r => r !== row)
        .reduce((sum, r) => sum + getRowWorktime(r), 0);

    // 浮動小数点誤差（例: 2.3000000000000003）を避けるため小数第 2 位で丸める
    input.value = String(Math.round((totalWorktime - otherTasks) * 100) / 100);

    // miteras 側の再計算を走らせるため change イベントを発火
    input.dispatchEvent(new Event('change', { bubbles: true }));
};

const createAdjustButton = (): HTMLButtonElement => {
    const button = document.createElement('button');
    button.type = 'button'; // フォーム送信を防ぐ
    button.className = `btnAction btnAction--S char2 ${ADJUST_BUTTON_CLASS}`;
    button.innerHTML = '<span>時間調整</span>';
    button.addEventListener('click', event => {
        const row = (event.currentTarget as HTMLElement).closest<HTMLElement>('tr');
        if (row) adjustWorktime(row);
    });
    return button;
};

const syncAdjustButtons = (): void => {
    getTaskRows().forEach(row => {
        const clearButton = row.querySelector(SELECTOR.taskClearButton);
        if (!clearButton?.parentNode) return;

        let button = row.querySelector<HTMLButtonElement>(`.${ADJUST_BUTTON_CLASS}`);
        if (!button) {
            button = createAdjustButton();
            clearButton.parentNode.insertBefore(button, clearButton);
        }

        // 工数欄が入力不可ならボタンも無効化
        const input = row.querySelector<HTMLInputElement>(SELECTOR.taskWorktime);
        const disabled = !input || input.disabled;
        if (button.disabled !== disabled) button.disabled = disabled;
    });
};

// =====================================================================
// 全体制御
// =====================================================================

/** 拡張機能が追加した要素・属性を取り除く（設定変更時に使用） */
const cleanup = (): void => {
    document.getElementById(RELOAD_BUTTON_ID)?.remove();
    document.querySelectorAll(`.${ADJUST_BUTTON_CLASS}`).forEach(el => el.remove());
    document.querySelectorAll(`[list="${DATALIST_ID}"]`).forEach(el => el.removeAttribute('list'));
    document.getElementById(DATALIST_ID)?.remove();
    document.querySelectorAll(`.${MISMATCH_CLASS}`).forEach(el => el.classList.remove(MISMATCH_CLASS));
    document.querySelectorAll(`.${OFFICE_CLASS}`).forEach(el => el.classList.remove(OFFICE_CLASS));
};

const runFeature = (name: string, fn: () => void): void => {
    try {
        fn();
    } catch (e) {
        console.error(LOG_PREFIX, `${name} でエラーが発生しました`, e);
    }
};

const runPass = (): void => {
    passScheduled = false;
    // 自分の DOM 変更で再度コールバックされないよう、処理中は監視を止める
    observer?.disconnect();

    const { features } = settings;
    if (features.removeProjects) runFeature('プロジェクト除外', removeExcludedProjects);
    if (features.highlight) runFeature('色付け', highlightRows);
    if (features.remarksAutocomplete) runFeature('備考オートコンプリート', attachAutocomplete);
    if (features.reloadClockTimes) runFeature('出退勤時間再取得', addReloadClockButton);
    if (features.adjustWorktime) runFeature('時間調整', syncAdjustButtons);

    observer?.observe(document.body, OBSERVER_CONFIG);
};

const schedulePass = (): void => {
    if (passScheduled) return;
    passScheduled = true;
    requestAnimationFrame(runPass);
};

const init = async (): Promise<void> => {
    settings = await loadSettings();
    applyStyle();
    observer = new MutationObserver(schedulePass);
    runPass();

    // オプション画面で設定が変わったら即時反映
    // （除外済みのプロジェクトを戻すにはページの再読み込みが必要）
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'sync' || !changes[SETTINGS_KEY]) return;
        settings = normalizeSettings(changes[SETTINGS_KEY].newValue);
        observer?.disconnect();
        cleanup();
        applyStyle();
        runPass();
    });
};

init().catch(e => console.error(LOG_PREFIX, '初期化に失敗しました', e));
