"use strict";
(() => {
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
  var isValidWidth = (value) => WIDTH_PATTERN.test(value);
  var loadSettings = async () => {
    const stored = await chrome.storage.sync.get(SETTINGS_KEY);
    return normalizeSettings(stored[SETTINGS_KEY]);
  };
  var saveSettings = async (settings) => {
    await chrome.storage.sync.set({ [SETTINGS_KEY]: normalizeSettings(settings) });
  };

  // src/options/options.ts
  var form = document.getElementById("settings-form");
  var status = document.getElementById("status");
  var resetButton = document.getElementById("reset");
  var FEATURE_KEYS = Object.keys(DEFAULT_SETTINGS.features);
  var field = (name) => form.elements.namedItem(name);
  var toLines = (text) => text.split(/\r?\n/).map((v) => v.trim()).filter((v) => v.length > 0);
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
  };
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
  var showStatus = (message) => {
    status.textContent = message;
    window.setTimeout(() => {
      if (status.textContent === message)
        status.textContent = "";
    }, 3e3);
  };
  var widthInput = field("dialogWidth");
  widthInput.addEventListener("input", () => {
    widthInput.setCustomValidity(isValidWidth(widthInput.value.trim()) ? "" : "\u4F8B: 1400px / 90vw / 95% \u306E\u5F62\u5F0F\u3067\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044");
  });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!form.reportValidity())
      return;
    await saveSettings(collect());
    showStatus("\u4FDD\u5B58\u3057\u307E\u3057\u305F\u3002\u958B\u3044\u3066\u3044\u308B miteras \u306E\u753B\u9762\u306B\u3082\u53CD\u6620\u3055\u308C\u307E\u3059\u3002");
  });
  resetButton.addEventListener("click", () => {
    render(DEFAULT_SETTINGS);
    widthInput.setCustomValidity("");
    showStatus("\u521D\u671F\u5024\u3092\u8868\u793A\u3057\u307E\u3057\u305F\u3002\u300C\u4FDD\u5B58\u300D\u3067\u78BA\u5B9A\u3057\u307E\u3059\u3002");
  });
  loadSettings().then(render);
})();
