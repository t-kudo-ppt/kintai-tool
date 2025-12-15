"use strict";
(() => {
  // src/utils/parser.ts
  function parseWorkConditionPage() {
    const days = [];
    const rows = document.querySelectorAll(".listWork__body .listWork__row");
    rows.forEach((row) => {
      try {
        const dateCell = row.querySelector(".listWork__cell--date");
        const dateStr = dateCell?.textContent?.trim() || "";
        const dayMatch = dateStr.match(/^(\d{1,2})/);
        const dayOfMonth = dayMatch ? parseInt(dayMatch[1], 10) : 0;
        if (dayOfMonth === 0)
          return;
        const typeCell = row.querySelector(".listWork__cell--workType");
        const type = typeCell?.textContent?.trim() || "";
        const statusButton = row.querySelector(".btnStatus");
        const status = statusButton?.textContent?.trim() || "";
        const hoursCells = row.querySelectorAll(".listWork__cell--time");
        let projectHours = "00:00";
        const projectCell = row.querySelector(".listWork__cell--projectTime");
        if (projectCell) {
          projectHours = projectCell.textContent?.trim() || "00:00";
        } else if (hoursCells.length > 0) {
          const lastCell = hoursCells[hoursCells.length - 1];
          projectHours = lastCell?.textContent?.trim() || "00:00";
        }
        days.push({
          dateStr,
          dayOfMonth,
          type,
          status,
          projectHours
        });
      } catch (e) {
        console.error("[Kintai Extension] Error parsing row:", e);
      }
    });
    return days;
  }

  // src/utils/storage.ts
  var STORAGE_KEY = "kintai_work_data";
  async function saveWorkData(data) {
    await chrome.storage.local.set({ [STORAGE_KEY]: data });
    console.log("[Kintai Extension] Work data saved:", data.yearMonth);
  }
  function getCurrentYearMonth() {
    const now = /* @__PURE__ */ new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    return `${year}-${month}`;
  }

  // src/content/collector.ts
  function getDisplayedYearMonth() {
    const monthDisplay = document.querySelector(".monthPager__current");
    if (monthDisplay) {
      const text = monthDisplay.textContent?.trim() || "";
      const match = text.match(/(\d{4})年(\d{1,2})月/);
      if (match) {
        const year = match[1];
        const month = match[2].padStart(2, "0");
        return `${year}-${month}`;
      }
    }
    return getCurrentYearMonth();
  }
  async function collectAndSave() {
    console.log("[Kintai Extension] Collecting work data...");
    const yearMonth = getDisplayedYearMonth();
    const currentYearMonth = getCurrentYearMonth();
    if (yearMonth !== currentYearMonth) {
      console.log("[Kintai Extension] Not current month, skipping save:", yearMonth);
      return;
    }
    const days = parseWorkConditionPage();
    if (days.length === 0) {
      console.log("[Kintai Extension] No data found");
      return;
    }
    const data = {
      yearMonth,
      days,
      savedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await saveWorkData(data);
    console.log("[Kintai Extension] Saved", days.length, "days for", yearMonth);
  }
  function waitForContent() {
    return new Promise((resolve) => {
      const rows = document.querySelectorAll(".listWork__body .listWork__row");
      if (rows.length > 0) {
        console.log("[Kintai Extension] Content already present");
        resolve();
        return;
      }
      const observer = new MutationObserver((mutations, obs) => {
        const rows2 = document.querySelectorAll(".listWork__body .listWork__row");
        if (rows2.length > 0) {
          console.log("[Kintai Extension] Content detected via MutationObserver");
          obs.disconnect();
          resolve();
        }
      });
      observer.observe(document.body, {
        childList: true,
        subtree: true
      });
      setTimeout(() => {
        observer.disconnect();
        console.log("[Kintai Extension] Timeout reached");
        resolve();
      }, 1e4);
    });
  }
  async function main() {
    console.log("[Kintai Extension] Collector script loaded");
    await waitForContent();
    await collectAndSave();
  }
  main().catch(console.error);
})();
