"use strict";
(() => {
  // src/shared/constants.ts
  var LOG_PREFIX = "[miteras-tool]";
  var RECALC_WORKTIME_EVENT = "miteras-tool:recalc-worktime";

  // src/content/page-bridge.ts
  document.addEventListener(RECALC_WORKTIME_EVENT, () => {
    if (typeof countTotalBreaktimes === "function")
      countTotalBreaktimes();
    else
      console.warn(LOG_PREFIX, "countTotalBreaktimes \u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093");
    if (typeof countTotalWorktime === "function")
      countTotalWorktime();
    else
      console.warn(LOG_PREFIX, "countTotalWorktime \u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093");
    if (typeof compareWorkHours === "function")
      compareWorkHours();
    else
      console.warn(LOG_PREFIX, "compareWorkHours \u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093");
  });
})();
