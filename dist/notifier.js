"use strict";
(() => {
  // src/utils/storage.ts
  var STORAGE_KEY = "kintai_work_data";
  var DISMISSED_KEY = "kintai_dismissed";
  async function loadWorkData() {
    const result = await chrome.storage.local.get(STORAGE_KEY);
    return result[STORAGE_KEY] || null;
  }
  async function saveDismissedInfo(info) {
    await chrome.storage.local.set({ [DISMISSED_KEY]: info });
  }
  async function isDismissedToday() {
    const result = await chrome.storage.local.get(DISMISSED_KEY);
    const info = result[DISMISSED_KEY];
    if (!info)
      return false;
    const today = (/* @__PURE__ */ new Date()).toISOString().split("T")[0];
    return info.dismissedDate === today;
  }
  function getCurrentYearMonth() {
    const now = /* @__PURE__ */ new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    return `${year}-${month}`;
  }

  // src/utils/parser.ts
  function isIncomplete(day, today) {
    if (day.dayOfMonth >= today.getDate()) {
      return false;
    }
    const isHolidayOrFullLeave = day.type.includes("\u4F11\u65E5") || day.type.includes("\u5168\u4F11");
    const isApproved = day.status === "\u7533\u8ACB\u6E08" || day.status === "\u627F\u8A8D\u6E08";
    if (isHolidayOrFullLeave) {
      return !isApproved;
    } else {
      return !isApproved || day.projectHours === "00:00";
    }
  }
  function countIncompleteDays(days) {
    const today = /* @__PURE__ */ new Date();
    return days.filter((day) => isIncomplete(day, today)).length;
  }

  // src/content/notifier.ts
  var THRESHOLD_DAYS = 3;
  function showNotification(incompleteDays) {
    const existing = document.getElementById("kintai-notification");
    if (existing) {
      existing.remove();
    }
    const banner = document.createElement("div");
    banner.id = "kintai-notification";
    banner.className = "kintai-notification";
    const message = document.createElement("span");
    message.className = "kintai-notification__message";
    message.textContent = `\u26A0\uFE0F \u52E4\u6020\u304C${incompleteDays}\u65E5\u9593\u5165\u529B\u3055\u308C\u3066\u3044\u307E\u305B\u3093\u3002\u5165\u529B\u3057\u3066\u304F\u3060\u3055\u3044\u3002`;
    const closeButton = document.createElement("button");
    closeButton.className = "kintai-notification__close";
    closeButton.textContent = "\xD7";
    closeButton.setAttribute("aria-label", "\u9589\u3058\u308B");
    closeButton.addEventListener("click", async () => {
      banner.remove();
      await saveDismissedInfo({
        dismissedDate: (/* @__PURE__ */ new Date()).toISOString().split("T")[0]
      });
    });
    banner.appendChild(message);
    banner.appendChild(closeButton);
    document.body.insertBefore(banner, document.body.firstChild);
  }
  async function main() {
    console.log("[Kintai Extension] Notifier script loaded");
    if (await isDismissedToday()) {
      console.log("[Kintai Extension] Notification dismissed today");
      return;
    }
    const data = await loadWorkData();
    if (!data) {
      console.log("[Kintai Extension] No saved data found");
      return;
    }
    const currentYearMonth = getCurrentYearMonth();
    if (data.yearMonth !== currentYearMonth) {
      console.log("[Kintai Extension] Saved data is not current month:", data.yearMonth);
      return;
    }
    const incompleteDays = countIncompleteDays(data.days);
    console.log("[Kintai Extension] Incomplete days:", incompleteDays);
    if (incompleteDays >= THRESHOLD_DAYS) {
      showNotification(incompleteDays);
    }
  }
  main().catch(console.error);
})();
