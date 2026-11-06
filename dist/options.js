"use strict";
(() => {
  // src/shared/remarksHistory.ts
  var REMARKS_HISTORY_KEY = "remarksHistory";
  var LEARNING_RULES = {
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
    maxTextLength: 100
  };
  var DAY_MS = 24 * 60 * 60 * 1e3;
  var DAY_PATTERN = /^\d{4}\/\d{2}\/\d{2}$/;
  var emptyHistory = () => ({ categories: {}, ignored: {} });
  var isValidDay = (day) => DAY_PATTERN.test(day);
  var isRecord = (v) => !!v && typeof v === "object" && !Array.isArray(v);
  var normalizeHistory = (raw) => {
    const history = emptyHistory();
    if (!isRecord(raw))
      return history;
    if (isRecord(raw.categories)) {
      for (const [category, entries] of Object.entries(raw.categories)) {
        if (!category || !Array.isArray(entries))
          continue;
        const valid = entries.filter(isRecord).filter((e) => typeof e.text === "string" && e.text.trim() && typeof e.lastUsed === "number" && Array.isArray(e.days)).map((e) => ({
          text: e.text.trim(),
          days: e.days.filter((d) => typeof d === "string" && isValidDay(d)),
          lastUsed: e.lastUsed
        }));
        if (valid.length)
          history.categories[category] = valid;
      }
    }
    if (isRecord(raw.ignored)) {
      for (const [category, texts] of Object.entries(raw.ignored)) {
        if (!category || !Array.isArray(texts))
          continue;
        const valid = texts.filter((t) => typeof t === "string" && !!t.trim());
        if (valid.length)
          history.ignored[category] = valid;
      }
    }
    return history;
  };
  var isIgnored = (history, category, text) => history.ignored[category]?.includes(text) ?? false;
  var isExpired = (entry, now) => entry.lastUsed < now - LEARNING_RULES.expireDays * DAY_MS;
  var getEligibleEntries = (history, category, now) => (history.categories[category] ?? []).filter((e) => e.days.length >= LEARNING_RULES.minDays && !isExpired(e, now) && !isIgnored(history, category, e.text)).sort((a, b) => b.lastUsed - a.lastUsed || b.days.length - a.days.length);
  var getLearnedCandidates = (history, category, now, exclude) => getEligibleEntries(history, category, now).filter((e) => !exclude.includes(e.text)).slice(0, LEARNING_RULES.maxCandidates).map((e) => e.text);
  var ignoreRemark = (history, category, text) => {
    const list = history.ignored[category] ??= [];
    if (!list.includes(text))
      list.push(text);
    if (list.length > LEARNING_RULES.maxIgnoredPerCategory)
      list.splice(0, list.length - LEARNING_RULES.maxIgnoredPerCategory);
  };
  var restoreRemark = (history, category, text) => {
    const list = history.ignored[category];
    if (!list)
      return;
    const rest = list.filter((t) => t !== text);
    if (rest.length)
      history.ignored[category] = rest;
    else
      delete history.ignored[category];
  };
  var loadHistory = async () => {
    const stored = await chrome.storage.local.get(REMARKS_HISTORY_KEY);
    return normalizeHistory(stored[REMARKS_HISTORY_KEY]);
  };
  var saveHistory = async (history) => {
    await chrome.storage.local.set({ [REMARKS_HISTORY_KEY]: history });
  };
  var clearHistory = async () => {
    await chrome.storage.local.remove(REMARKS_HISTORY_KEY);
  };

  // src/shared/settings.ts
  var SETTINGS_KEY = "settings";
  var DEFAULT_SETTINGS = {
    features: {
      dialogLayout: true,
      removeProjects: true,
      highlight: true,
      remarksAutocomplete: true,
      remarksLearning: true,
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
  var isValidWidth = (value) => WIDTH_PATTERN.test(value);
  var EXPORT_FORMAT = "miteras-tool-settings";
  var EXPORT_VERSION = 1;
  var createSettingsExport = (settings, exportedAt) => ({
    format: EXPORT_FORMAT,
    version: EXPORT_VERSION,
    exportedAt,
    settings: normalizeSettings(settings)
  });
  var SETTING_KEYS = Object.keys(DEFAULT_SETTINGS);
  var parseImportedSettings = (text) => {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error("JSON \u3068\u3057\u3066\u8AAD\u307F\u8FBC\u3081\u307E\u305B\u3093\u3067\u3057\u305F\u3002");
    }
    if (!data || typeof data !== "object" || Array.isArray(data)) {
      throw new Error("\u8A2D\u5B9A\u30D5\u30A1\u30A4\u30EB\u306E\u5F62\u5F0F\u304C\u6B63\u3057\u304F\u3042\u308A\u307E\u305B\u3093\u3002");
    }
    const record = data;
    const body = record.format === EXPORT_FORMAT ? record.settings : record;
    if (!body || typeof body !== "object" || Array.isArray(body) || !SETTING_KEYS.some((key) => key in body)) {
      throw new Error("miteras \u30CF\u30C3\u30AF\u30C4\u30FC\u30EB\u306E\u8A2D\u5B9A\u30D5\u30A1\u30A4\u30EB\u3067\u306F\u3042\u308A\u307E\u305B\u3093\u3002");
    }
    return normalizeSettings(body);
  };
  var loadSettings = async () => {
    const stored = await chrome.storage.sync.get(SETTINGS_KEY);
    return normalizeSettings(stored[SETTINGS_KEY]);
  };
  var saveSettings = async (settings) => {
    await chrome.storage.sync.set({ [SETTINGS_KEY]: normalizeSettings(settings) });
  };

  // src/options/options.ts
  var byId = (id) => document.getElementById(id);
  var form = byId("settings-form");
  var status = byId("status");
  var resetButton = byId("reset");
  var learnedList = byId("learned-list");
  var ignoredWrap = byId("ignored-wrap");
  var ignoredList = byId("ignored-list");
  var clearHistoryButton = byId("clear-history");
  var exportButton = byId("export");
  var importButton = byId("import");
  var importFile = byId("import-file");
  var shareStatus = byId("share-status");
  var FEATURE_KEYS = Object.keys(DEFAULT_SETTINGS.features);
  var savedSettings = DEFAULT_SETTINGS;
  var latestHistory = { categories: {}, ignored: {} };
  var dirty = false;
  var field = (name) => form.elements.namedItem(name);
  var toLines = (text) => text.split(/\r?\n/).map((v) => v.trim()).filter((v) => v.length > 0);
  var pad2 = (n) => String(n).padStart(2, "0");
  var formatDate = (ms) => {
    const d = new Date(ms);
    return `${d.getFullYear()}/${pad2(d.getMonth() + 1)}/${pad2(d.getDate())}`;
  };
  var formatDayCount = (count) => count >= LEARNING_RULES.maxDaysKept ? `${LEARNING_RULES.maxDaysKept} \u65E5\u4EE5\u4E0A` : `${count} \u65E5`;
  var el = (tag, props = {}, children = []) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };
  var flash = (target, message, ms = 3e3) => {
    target.textContent = message;
    window.setTimeout(() => {
      if (target.textContent === message)
        target.textContent = "";
    }, ms);
  };
  var render = (s) => {
    FEATURE_KEYS.forEach((key) => {
      field(key).checked = s.features[key];
    });
    field("dialogWidth").value = s.dialogWidth;
    field("excludeProjects").value = s.excludeProjects.join("\n");
    field("mismatchColor").value = s.mismatchColor;
    field("officeColor").value = s.officeColor;
    field("officeMarks").value = s.officeMarks.join("\n");
    field("suggestions").value = s.suggestions.join("\n");
    widthInput.setCustomValidity("");
    syncSubOptions();
  };
  var syncSubOptions = () => {
    field("remarksLearning").disabled = !field("remarksAutocomplete").checked;
  };
  field("remarksAutocomplete").addEventListener("change", syncSubOptions);
  var collect = () => {
    const features = { ...DEFAULT_SETTINGS.features };
    FEATURE_KEYS.forEach((key) => {
      features[key] = field(key).checked;
    });
    return {
      features,
      dialogWidth: field("dialogWidth").value.trim(),
      excludeProjects: toLines(field("excludeProjects").value),
      mismatchColor: field("mismatchColor").value,
      officeColor: field("officeColor").value,
      officeMarks: toLines(field("officeMarks").value),
      suggestions: toLines(field("suggestions").value)
    };
  };
  var widthInput = field("dialogWidth");
  widthInput.addEventListener("input", () => {
    widthInput.setCustomValidity(isValidWidth(widthInput.value.trim()) ? "" : "\u4F8B: 1400px / 90vw / 95% \u306E\u5F62\u5F0F\u3067\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044");
  });
  form.addEventListener("input", () => {
    dirty = true;
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity())
      return;
    await saveSettings(collect());
    dirty = false;
    flash(status, "\u4FDD\u5B58\u3057\u307E\u3057\u305F\u3002\u958B\u3044\u3066\u3044\u308B miteras \u306E\u753B\u9762\u306B\u3082\u53CD\u6620\u3055\u308C\u307E\u3059\u3002");
  });
  resetButton.addEventListener("click", () => {
    render(DEFAULT_SETTINGS);
    dirty = true;
    flash(status, "\u521D\u671F\u5024\u3092\u8868\u793A\u3057\u307E\u3057\u305F\u3002\u300C\u4FDD\u5B58\u300D\u3067\u78BA\u5B9A\u3057\u307E\u3059\u3002");
  });
  var updateHistory = async (mutate) => {
    const history = await loadHistory();
    mutate(history);
    await saveHistory(history);
  };
  var renderHistory = (history) => {
    latestHistory = history;
    const now = Date.now();
    const fixed = savedSettings.suggestions;
    const groups = Object.keys(history.categories).sort((a, b) => a.localeCompare(b, "ja")).map((category) => ({
      category,
      entries: getEligibleEntries(history, category, now),
      shown: new Set(getLearnedCandidates(history, category, now, fixed))
    })).filter((group) => group.entries.length > 0);
    learnedList.replaceChildren(
      ...groups.length === 0 ? [el("p", { className: "empty" }, ["\u5019\u88DC\u306B\u51FA\u3066\u3044\u308B\u5B66\u7FD2\u6E08\u307F\u306E\u5099\u8003\u306F\u307E\u3060\u3042\u308A\u307E\u305B\u3093\u3002"])] : groups.map(
        ({ category, entries, shown }) => el("div", { className: "category" }, [
          el("h3", {}, [category]),
          el(
            "ul",
            { className: "remark-list" },
            entries.map((entry) => {
              const remark = shown.has(entry.text) ? "" : fixed.includes(entry.text) ? "\u30FB\u56FA\u5B9A\u306E\u5019\u88DC\u3068\u540C\u3058\u305F\u3081\u975E\u8868\u793A" : "\u30FB\u4E0A\u9650 5 \u4EF6\u3092\u8D85\u3048\u305F\u305F\u3081\u975E\u8868\u793A";
              const button = el("button", { type: "button", textContent: "\u5019\u88DC\u304B\u3089\u5916\u3059" });
              button.addEventListener("click", () => {
                updateHistory((h) => ignoreRemark(h, category, entry.text)).catch(console.error);
              });
              return el("li", { className: shown.has(entry.text) ? "" : "muted" }, [
                el("span", { className: "text" }, [entry.text]),
                el("small", {}, [`${formatDayCount(entry.days.length)}\u30FB\u6700\u7D42 ${formatDate(entry.lastUsed)}${remark}`]),
                button
              ]);
            })
          )
        ])
      )
    );
    const ignoredGroups = Object.entries(history.ignored).sort(([a], [b]) => a.localeCompare(b, "ja"));
    ignoredWrap.hidden = ignoredGroups.length === 0;
    ignoredList.replaceChildren(
      ...ignoredGroups.map(
        ([category, texts]) => el("div", { className: "category" }, [
          el("h3", {}, [category]),
          el(
            "ul",
            { className: "remark-list" },
            texts.map((text) => {
              const button = el("button", { type: "button", textContent: "\u623B\u3059" });
              button.addEventListener("click", () => {
                updateHistory((h) => restoreRemark(h, category, text)).catch(console.error);
              });
              return el("li", {}, [el("span", { className: "text" }, [text]), button]);
            })
          )
        ])
      )
    );
  };
  clearHistoryButton.addEventListener("click", () => {
    if (!window.confirm("\u5B66\u7FD2\u3057\u305F\u5099\u8003\u3068\u300C\u5019\u88DC\u304B\u3089\u5916\u3057\u305F\u5099\u8003\u300D\u3092\u3059\u3079\u3066\u524A\u9664\u3057\u307E\u3059\u3002\u3088\u308D\u3057\u3044\u3067\u3059\u304B\uFF1F"))
      return;
    clearHistory().catch(console.error);
  });
  exportButton.addEventListener("click", async () => {
    const settings = await loadSettings();
    const now = /* @__PURE__ */ new Date();
    const payload = createSettingsExport(settings, now.toISOString());
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = el("a", {
      href: url,
      download: `miteras-tool-settings-${now.getFullYear()}${pad2(now.getMonth() + 1)}${pad2(now.getDate())}.json`
    });
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1e3);
    flash(
      shareStatus,
      dirty ? "\u4FDD\u5B58\u6E08\u307F\u306E\u8A2D\u5B9A\u3092\u30A8\u30AF\u30B9\u30DD\u30FC\u30C8\u3057\u307E\u3057\u305F\uFF08\u753B\u9762\u4E0A\u306E\u672A\u4FDD\u5B58\u306E\u5909\u66F4\u306F\u542B\u307E\u308C\u3066\u3044\u307E\u305B\u3093\uFF09\u3002" : "\u8A2D\u5B9A\u3092\u30A8\u30AF\u30B9\u30DD\u30FC\u30C8\u3057\u307E\u3057\u305F\u3002",
      6e3
    );
  });
  importButton.addEventListener("click", () => importFile.click());
  importFile.addEventListener("change", async () => {
    const file = importFile.files?.[0];
    importFile.value = "";
    if (!file)
      return;
    try {
      const settings = parseImportedSettings(await file.text());
      if (!window.confirm(`\u300C${file.name}\u300D\u306E\u5185\u5BB9\u3067\u73FE\u5728\u306E\u8A2D\u5B9A\u3092\u4E0A\u66F8\u304D\u3057\u307E\u3059\u3002\u3088\u308D\u3057\u3044\u3067\u3059\u304B\uFF1F`))
        return;
      await saveSettings(settings);
      render(settings);
      dirty = false;
      flash(shareStatus, "\u30A4\u30F3\u30DD\u30FC\u30C8\u3057\u307E\u3057\u305F\u3002\u958B\u3044\u3066\u3044\u308B miteras \u306E\u753B\u9762\u306B\u3082\u53CD\u6620\u3055\u308C\u307E\u3059\u3002", 6e3);
    } catch (e) {
      flash(shareStatus, `\u30A4\u30F3\u30DD\u30FC\u30C8\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F: ${e instanceof Error ? e.message : String(e)}`, 8e3);
    }
  });
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync" && changes[SETTINGS_KEY]) {
      savedSettings = normalizeSettings(changes[SETTINGS_KEY].newValue);
      renderHistory(latestHistory);
    }
    if (area === "local" && changes[REMARKS_HISTORY_KEY]) {
      renderHistory(normalizeHistory(changes[REMARKS_HISTORY_KEY].newValue));
    }
  });
  Promise.all([loadSettings(), loadHistory()]).then(([settings, history]) => {
    savedSettings = settings;
    render(settings);
    renderHistory(history);
  }).catch(console.error);
})();
