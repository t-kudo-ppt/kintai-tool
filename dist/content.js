"use strict";
(() => {
  // src/shared/constants.ts
  var LOG_PREFIX = "[miteras-tool]";
  var RECALC_WORKTIME_EVENT = "miteras-tool:recalc-worktime";

  // src/shared/settings.ts
  var SETTINGS_KEY = "settings";
  var DEFAULT_SETTINGS = {
    features: {
      dialogLayout: true,
      removeProjects: true,
      highlight: true,
      remarksAutocomplete: true,
      reloadClockTimes: true,
      adjustWorktime: true
    },
    dialogWidth: "1400px",
    excludeProjects: [],
    suggestions: [
      "1on1",
      "EITA0006_\u500B\u4EBA\u5B66\u7FD2_Udemy_01_\u30AF\u30E9\u30A6\u30C9\u30B3\u30F3\u30D4\u30E5\u30FC\u30C6\u30A3\u30F3\u30B0",
      "\u76EE\u6A19\u8A2D\u5B9A",
      "SSOL\u30AD\u30C3\u30AF\u30AA\u30D5",
      "\u90E8\u4F1A",
      "\u793E\u54E1\u7DCF\u4F1A",
      "\u30B0\u30EB\u30FC\u30D7\u5185\u65BD\u7B56"
    ],
    mismatchColor: "#FFD700",
    officeColor: "#DDFFDD",
    officeMarks: ["\u51FA\u793E\u5F80\u5FA9", "\u51FA\u793E\u7247\u9053"]
  };
  var LEGACY_OFFICE_MARKS = ["\u51FA\u5F80\u5728\u7121", "\u51FA\u7247\u5728\u7121"];
  var WIDTH_PATTERN = /^\d+(\.\d+)?(px|%|vw|em|rem)$/;
  var COLOR_PATTERN = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  var toStringList = (value, fallback) => {
    if (!Array.isArray(value))
      return [...fallback];
    return value.filter((v) => typeof v === "string").map((v) => v.trim()).filter((v) => v.length > 0);
  };
  var pick = (value, isValid, fallback) => isValid(value) ? value : fallback;
  var migrateOfficeMarks = (marks) => {
    const isLegacy = marks.length === LEGACY_OFFICE_MARKS.length && LEGACY_OFFICE_MARKS.every((mark) => marks.includes(mark));
    return isLegacy ? [...DEFAULT_SETTINGS.officeMarks] : marks;
  };
  var normalizeSettings = (raw) => {
    const src = raw && typeof raw === "object" ? raw : {};
    const rawFeatures = src.features && typeof src.features === "object" ? src.features : {};
    const features = { ...DEFAULT_SETTINGS.features };
    Object.keys(features).forEach((key) => {
      if (typeof rawFeatures[key] === "boolean")
        features[key] = rawFeatures[key];
    });
    return {
      features,
      dialogWidth: pick(src.dialogWidth, (v) => typeof v === "string" && WIDTH_PATTERN.test(v), DEFAULT_SETTINGS.dialogWidth),
      excludeProjects: toStringList(src.excludeProjects, DEFAULT_SETTINGS.excludeProjects),
      suggestions: toStringList(src.suggestions, DEFAULT_SETTINGS.suggestions),
      mismatchColor: pick(src.mismatchColor, (v) => typeof v === "string" && COLOR_PATTERN.test(v), DEFAULT_SETTINGS.mismatchColor),
      officeColor: pick(src.officeColor, (v) => typeof v === "string" && COLOR_PATTERN.test(v), DEFAULT_SETTINGS.officeColor),
      officeMarks: migrateOfficeMarks(toStringList(src.officeMarks, DEFAULT_SETTINGS.officeMarks))
    };
  };
  var loadSettings = async () => {
    const stored = await chrome.storage.sync.get(SETTINGS_KEY);
    return normalizeSettings(stored[SETTINGS_KEY]);
  };

  // src/content/content.ts
  var STYLE_ID = "miteras-tool-style";
  var DATALIST_ID = "miteras-tool-remarks";
  var RELOAD_BUTTON_ID = "miteras-tool-reload-clock";
  var ADJUST_BUTTON_CLASS = "miteras-tool-adjust-button";
  var MISMATCH_CLASS = "miteras-tool-mismatch";
  var OFFICE_CLASS = "miteras-tool-office";
  var SELECTOR = {
    dialog: "#daily-detail-body",
    projectOption: ".project-select option",
    monthRow: ".table01__row",
    remarksInput: ".formsTxtBox.formsTxtBox--S.task-project-remarks",
    clockArea: ".align-right.u_w22.form-group",
    dialogDate: ".modalAction__date--MD",
    workTimeIn: "#work-time-in",
    workTimeOut: "#work-time-out",
    taskRow: "tr.tasks-div.form-group",
    taskTemplate: "#task-template",
    taskWorktime: "input.task-project-worktime",
    taskClearButton: ".task-clear-button",
    totalWorktime: "#total-worktime"
  };
  var COLUMN = {
    clockIn: 7,
    clockOut: 8,
    workHours: 16,
    projectHours: 17,
    workStyle: 18
  };
  var TASK_TABLE = "#daily-detail-body :is(.modalAction__PJTable02, .modalAction__PJTable02Head)";
  var TASK_COLUMN_RULES = [
    [".u_w12", "width: 6% !important;"],
    // タスク名
    [".u_w18", "width: 12% !important;"],
    // 大・中・小カテゴリ（×3）
    [".u_w5", "width: 5% !important;"],
    // 工数(分)
    [".u_w8:not(:last-child)", "width: 8% !important;"],
    // 工数(時分)
    [".u_w15", "width: 35% !important;"],
    // 備考
    [".u_w8:last-child", "width: 10% !important; white-space: nowrap;"]
    // 時間調整・クリアボタン（横並び）
  ];
  var OBSERVER_CONFIG = {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ["disabled"]
  };
  var settings;
  var observer = null;
  var passScheduled = false;
  var cellText = (el) => el?.innerText?.trim() ?? "";
  var buildCss = (s) => {
    const rules = [];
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
    return rules.join("\n");
  };
  var applyStyle = () => {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      (document.head ?? document.documentElement).appendChild(style);
    }
    style.textContent = buildCss(settings);
  };
  var removeExcludedProjects = () => {
    const targets = settings.excludeProjects;
    if (targets.length === 0)
      return;
    document.querySelectorAll(SELECTOR.projectOption).forEach((option) => {
      const label = option.textContent ?? "";
      if (targets.some((t) => label.includes(t)))
        option.remove();
    });
  };
  var highlightRows = () => {
    document.querySelectorAll(SELECTOR.monthRow).forEach((row) => {
      const cells = row.children;
      if (cells.length <= COLUMN.workStyle)
        return;
      const workHours = cellText(cells[COLUMN.workHours]);
      const projectHours = cellText(cells[COLUMN.projectHours]);
      row.classList.toggle(MISMATCH_CLASS, workHours !== "00:00" && workHours !== projectHours);
      const workStyle = cellText(cells[COLUMN.workStyle]);
      cells[COLUMN.workStyle].classList.toggle(OFFICE_CLASS, settings.officeMarks.includes(workStyle));
    });
  };
  var ensureDatalist = () => {
    let datalist = document.getElementById(DATALIST_ID);
    if (!datalist) {
      datalist = document.createElement("datalist");
      datalist.id = DATALIST_ID;
      document.body.appendChild(datalist);
    }
    const key = JSON.stringify(settings.suggestions);
    if (datalist.dataset.key === key)
      return;
    datalist.replaceChildren(
      ...settings.suggestions.map((value) => {
        const option = document.createElement("option");
        option.value = value;
        return option;
      })
    );
    datalist.dataset.key = key;
  };
  var attachAutocomplete = () => {
    ensureDatalist();
    document.querySelectorAll(SELECTOR.remarksInput).forEach((input) => {
      if (input.getAttribute("list") !== DATALIST_ID)
        input.setAttribute("list", DATALIST_ID);
    });
  };
  var requestWorktimeRecalc = () => {
    document.dispatchEvent(new CustomEvent(RECALC_WORKTIME_EVENT));
  };
  var reloadClockTimes = () => {
    const dateText = document.querySelector(SELECTOR.dialogDate)?.textContent ?? "";
    const day = parseInt(dateText.split("/")[1] ?? "", 10);
    const row = Number.isNaN(day) ? void 0 : document.querySelectorAll(SELECTOR.monthRow)[day - 1];
    const timeIn = document.querySelector(SELECTOR.workTimeIn);
    const timeOut = document.querySelector(SELECTOR.workTimeOut);
    if (!row || !timeIn || !timeOut) {
      console.warn(LOG_PREFIX, "\u51FA\u9000\u52E4\u6642\u9593\u3092\u53D6\u5F97\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F", { dateText, day });
      return;
    }
    timeIn.value = cellText(row.children[COLUMN.clockIn]);
    timeOut.value = cellText(row.children[COLUMN.clockOut]);
    requestWorktimeRecalc();
  };
  var addReloadClockButton = () => {
    if (document.getElementById(RELOAD_BUTTON_ID))
      return;
    const target = document.querySelector(SELECTOR.clockArea);
    if (!target)
      return;
    const button = document.createElement("button");
    button.type = "button";
    button.id = RELOAD_BUTTON_ID;
    button.textContent = "\u51FA\u9000\u52E4\u6642\u9593\u518D\u53D6\u5F97";
    button.classList.add("btn", "btnAction", "btnAction--S", "u_maL7", "char2");
    button.addEventListener("click", reloadClockTimes);
    target.appendChild(button);
  };
  var parseNumber = (text) => {
    const match = text.match(/\d+(?:\.\d+)?/);
    return match ? parseFloat(match[0]) : 0;
  };
  var getTaskRows = () => Array.from(document.querySelectorAll(SELECTOR.taskRow)).filter(
    (row) => !row.closest(SELECTOR.taskTemplate)
  );
  var getRowWorktime = (row) => parseFloat(row.querySelector(SELECTOR.taskWorktime)?.value ?? "") || 0;
  var adjustWorktime = (row) => {
    const input = row.querySelector(SELECTOR.taskWorktime);
    if (!input)
      return;
    const totalWorktime = parseNumber(document.querySelector(SELECTOR.totalWorktime)?.innerText ?? "");
    const otherTasks = getTaskRows().filter((r) => r !== row).reduce((sum, r) => sum + getRowWorktime(r), 0);
    input.value = String(Math.round((totalWorktime - otherTasks) * 100) / 100);
    input.dispatchEvent(new Event("change", { bubbles: true }));
  };
  var createAdjustButton = () => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = `btnAction btnAction--S char2 ${ADJUST_BUTTON_CLASS}`;
    button.innerHTML = "<span>\u6642\u9593\u8ABF\u6574</span>";
    button.addEventListener("click", (event) => {
      const row = event.currentTarget.closest("tr");
      if (row)
        adjustWorktime(row);
    });
    return button;
  };
  var syncAdjustButtons = () => {
    getTaskRows().forEach((row) => {
      const clearButton = row.querySelector(SELECTOR.taskClearButton);
      if (!clearButton?.parentNode)
        return;
      let button = row.querySelector(`.${ADJUST_BUTTON_CLASS}`);
      if (!button) {
        button = createAdjustButton();
        clearButton.parentNode.insertBefore(button, clearButton);
      }
      const input = row.querySelector(SELECTOR.taskWorktime);
      const disabled = !input || input.disabled;
      if (button.disabled !== disabled)
        button.disabled = disabled;
    });
  };
  var cleanup = () => {
    document.getElementById(RELOAD_BUTTON_ID)?.remove();
    document.querySelectorAll(`.${ADJUST_BUTTON_CLASS}`).forEach((el) => el.remove());
    document.querySelectorAll(`[list="${DATALIST_ID}"]`).forEach((el) => el.removeAttribute("list"));
    document.getElementById(DATALIST_ID)?.remove();
    document.querySelectorAll(`.${MISMATCH_CLASS}`).forEach((el) => el.classList.remove(MISMATCH_CLASS));
    document.querySelectorAll(`.${OFFICE_CLASS}`).forEach((el) => el.classList.remove(OFFICE_CLASS));
  };
  var runFeature = (name, fn) => {
    try {
      fn();
    } catch (e) {
      console.error(LOG_PREFIX, `${name} \u3067\u30A8\u30E9\u30FC\u304C\u767A\u751F\u3057\u307E\u3057\u305F`, e);
    }
  };
  var runPass = () => {
    passScheduled = false;
    observer?.disconnect();
    const { features } = settings;
    if (features.removeProjects)
      runFeature("\u30D7\u30ED\u30B8\u30A7\u30AF\u30C8\u9664\u5916", removeExcludedProjects);
    if (features.highlight)
      runFeature("\u8272\u4ED8\u3051", highlightRows);
    if (features.remarksAutocomplete)
      runFeature("\u5099\u8003\u30AA\u30FC\u30C8\u30B3\u30F3\u30D7\u30EA\u30FC\u30C8", attachAutocomplete);
    if (features.reloadClockTimes)
      runFeature("\u51FA\u9000\u52E4\u6642\u9593\u518D\u53D6\u5F97", addReloadClockButton);
    if (features.adjustWorktime)
      runFeature("\u6642\u9593\u8ABF\u6574", syncAdjustButtons);
    observer?.observe(document.body, OBSERVER_CONFIG);
  };
  var schedulePass = () => {
    if (passScheduled)
      return;
    passScheduled = true;
    requestAnimationFrame(runPass);
  };
  var init = async () => {
    settings = await loadSettings();
    applyStyle();
    observer = new MutationObserver(schedulePass);
    runPass();
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "sync" || !changes[SETTINGS_KEY])
        return;
      settings = normalizeSettings(changes[SETTINGS_KEY].newValue);
      observer?.disconnect();
      cleanup();
      applyStyle();
      runPass();
    });
  };
  init().catch((e) => console.error(LOG_PREFIX, "\u521D\u671F\u5316\u306B\u5931\u6557\u3057\u307E\u3057\u305F", e));
})();
