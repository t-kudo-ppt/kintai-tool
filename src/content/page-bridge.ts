/**
 * ページワールド（MAIN world）で動くブリッジ
 *
 * Chrome 拡張の content script は「分離ワールド」で動くため、miteras 自身が定義した
 * グローバル関数（countTotalBreaktimes など）を直接呼べない。
 * このスクリプトはページと同じ JS 環境で動き、content.js からのイベントを受けて
 * miteras の再計算関数を呼び出す。chrome.* API はここでは使えない。
 */

import { LOG_PREFIX, RECALC_WORKTIME_EVENT } from '../shared/constants';

// miteras 側で定義されているグローバル関数（存在しない場合もある）
declare const countTotalBreaktimes: (() => void) | undefined;
declare const countTotalWorktime: (() => void) | undefined;
declare const compareWorkHours: (() => void) | undefined;

document.addEventListener(RECALC_WORKTIME_EVENT, () => {
    // typeof は未定義の識別子でも例外にならない
    if (typeof countTotalBreaktimes === 'function') countTotalBreaktimes();
    else console.warn(LOG_PREFIX, 'countTotalBreaktimes が見つかりません');

    if (typeof countTotalWorktime === 'function') countTotalWorktime();
    else console.warn(LOG_PREFIX, 'countTotalWorktime が見つかりません');

    if (typeof compareWorkHours === 'function') compareWorkHours();
    else console.warn(LOG_PREFIX, 'compareWorkHours が見つかりません');
});
