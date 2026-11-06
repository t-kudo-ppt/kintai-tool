/**
 * オプション画面
 */

import { DEFAULT_SETTINGS, FeatureFlags, isValidWidth, loadSettings, saveSettings, Settings } from '../shared/settings';

const form = document.getElementById('settings-form') as HTMLFormElement;
const status = document.getElementById('status') as HTMLSpanElement;
const resetButton = document.getElementById('reset') as HTMLButtonElement;

const FEATURE_KEYS = Object.keys(DEFAULT_SETTINGS.features) as (keyof FeatureFlags)[];

const field = <T extends HTMLElement>(name: string): T => form.elements.namedItem(name) as unknown as T;
const toLines = (text: string): string[] => text.split(/\r?\n/).map(v => v.trim()).filter(v => v.length > 0);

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
};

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

const showStatus = (message: string): void => {
    status.textContent = message;
    window.setTimeout(() => {
        if (status.textContent === message) status.textContent = '';
    }, 3000);
};

const widthInput = field<HTMLInputElement>('dialogWidth');
widthInput.addEventListener('input', () => {
    widthInput.setCustomValidity(isValidWidth(widthInput.value.trim()) ? '' : '例: 1400px / 90vw / 95% の形式で入力してください');
});

form.addEventListener('submit', async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    await saveSettings(collect());
    showStatus('保存しました。開いている miteras の画面にも反映されます。');
});

resetButton.addEventListener('click', () => {
    render(DEFAULT_SETTINGS);
    widthInput.setCustomValidity('');
    showStatus('初期値を表示しました。「保存」で確定します。');
});

loadSettings().then(render);
