(() => {
  const ROUTE = "#!/monthlyConsolidated_new2";
  const HOST_ID = "hmis-zero-filler-host";

  const onTargetPage = () =>
    location.hostname === "www.hmis.mohfw.gov.in" &&
    location.hash.includes(ROUTE);

  function getIndicatorTables() {
    const tables = [...document.querySelectorAll("table")];
    const matches = [];
    const reportingMonth = normalize(
      document.querySelector("#dfrommonth")?.value || ""
    );

    for (const table of tables) {
      // Some portal versions keep prior-month tables in the DOM but hide them.
      if (!table.getClientRects().length) continue;
      const rows = [...table.rows];
      const headerIndex = rows.findIndex((row) => {
        const labels = [...row.cells].map((cell) => normalize(cell.textContent));
        return (
          labels.some((label) => label.includes("indicator number")) &&
          labels.some((label) => label.includes("indicator name")) &&
          labels.some((label) => label.includes("remarks"))
        );
      });

      if (headerIndex < 0) continue;

      const headerCells = [...rows[headerIndex].cells];
      const monthIndices = headerCells.flatMap((cell, index) => {
        const label = normalize(cell.textContent);
        return /\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[-\s]\d{4}\b/i.test(label)
          ? [index]
          : [];
      });
      // Prefer the month selected in the form. If the portal does not expose
      // it as a value, use the last month header before Remarks.
      const currentMonthIndex = monthIndices.find((index) =>
        normalize(headerCells[index].textContent) === reportingMonth
      );
      const monthIndex = currentMonthIndex ?? monthIndices.at(-1);

      if (monthIndex == null) continue;
      matches.push({ rows, headerIndex, monthIndex });
    }

    return matches;
  }

  function normalize(value) {
    return (value || "").replace(/\s+/g, " ").trim().toLowerCase();
  }

  function fillCurrentSection() {
    const tables = getIndicatorTables();
    let filled = 0;
    const stats = { rows: 0, inputs: 0, blanks: 0, locked: 0, hidden: 0, otherValues: 0 };

    for (const { rows, headerIndex, monthIndex } of tables) {
      for (const row of rows.slice(headerIndex + 1)) {
        const cell = row.cells[monthIndex];
        if (!cell) continue;

        const inputs = [...cell.querySelectorAll("input")];
        if (!inputs.length) continue;
        stats.rows += 1;

        for (const input of inputs) {
          stats.inputs += 1;
          if (!(input instanceof HTMLInputElement)) continue;
          if (["hidden", "button", "submit", "reset", "checkbox", "radio", "file"].includes(input.type)) continue;
          if (input.disabled || input.readOnly) {
            stats.locked += 1;
            continue;
          }
          if (input.getAttribute("aria-hidden") === "true" || getComputedStyle(input).display === "none") {
            stats.hidden += 1;
            continue;
          }
          if (input.value.trim() !== "") {
            stats.otherValues += 1;
            continue;
          }
          stats.blanks += 1;

          const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set;
          setter.call(input, "0");
          input.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertText", data: "0" }));
          input.dispatchEvent(new Event("change", { bubbles: true }));
          input.blur();
          filled += 1;
        }
      }
    }

    return { filled, tableCount: tables.length, stats };
  }

  function getSectionTabs() {
    const candidates = [...document.querySelectorAll("a, button, [role='tab']")];
    const seen = new Set();
    return candidates.filter((element) => {
      const label = normalize(element.textContent);
      if (!/^part-[a-e]\s+m\d+/i.test(label)) return false;
      if (!element.getClientRects().length) return false;
      if (seen.has(label)) return false;
      seen.add(label);
      return true;
    });
  }

  function activeSectionTab(tabs) {
    return tabs.find((tab) =>
      tab.getAttribute("aria-selected") === "true" ||
      tab.classList.contains("active") ||
      tab.parentElement?.classList.contains("active")
    );
  }

  function indicatorSignature() {
    return getIndicatorTables()
      .map(({ rows, headerIndex, monthIndex }) => rows.slice(headerIndex + 1)
        .map((row) => `${normalize(row.cells[0]?.textContent)}:${normalize(row.cells[1]?.textContent)}`)
        .join("|"))
      .join("||");
  }

  async function waitForSectionChange(previousSignature) {
    const start = Date.now();
    let lastSignature = "";
    let stableChecks = 0;
    while (Date.now() - start < 2500) {
      await new Promise((resolve) => setTimeout(resolve, 75));
      const signature = indicatorSignature();
      if (signature && signature !== previousSignature) {
        stableChecks = signature === lastSignature ? stableChecks + 1 : 1;
        if (stableChecks >= 2) return;
      } else {
        stableChecks = 0;
      }
      lastSignature = signature;
    }
  }

  async function fillAllSections(status) {
    const tabs = getSectionTabs();
    if (!tabs.length) {
      const result = fillCurrentSection();
      return { ...result, sections: result.tableCount ? 1 : 0 };
    }

    const originalTab = activeSectionTab(tabs);
    let filled = 0;
    let sections = 0;
    const totals = { rows: 0, inputs: 0, blanks: 0, locked: 0, hidden: 0, otherValues: 0 };

    for (const tab of tabs) {
      if (!tab.isConnected) continue;
      const before = indicatorSignature();
      if (tab !== originalTab) {
        tab.click();
        await waitForSectionChange(before);
      }

      const result = fillCurrentSection();
      if (result.tableCount) sections += 1;
      filled += result.filled;
      for (const key of Object.keys(totals)) totals[key] += result.stats[key];
      status.textContent = `Processed ${sections} of ${tabs.length} sections…`;
    }

    if (originalTab?.isConnected) {
      const beforeRestore = indicatorSignature();
      originalTab.click();
      await waitForSectionChange(beforeRestore);
    }

    return { filled, sections, stats: totals };
  }

  function mountControl() {
    if (!onTargetPage() || document.getElementById(HOST_ID)) return;

    const host = document.createElement("div");
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .panel {
          position: fixed; z-index: 2147483647; right: 18px; bottom: 18px;
          width: min(320px, calc(100vw - 36px)); box-sizing: border-box;
          padding: 14px; border: 1px solid #cbd5e1; border-radius: 12px;
          background: #fff; color: #172033; box-shadow: 0 8px 28px #0f172a33;
          font: 14px/1.4 system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        }
        .title { margin: 0 0 5px; font-size: 14px; font-weight: 700; }
        .note { margin: 0 0 11px; color: #475569; font-size: 12px; }
        button {
          width: 100%; border: 0; border-radius: 8px; padding: 10px 12px;
          background: #0f766e; color: #fff; cursor: pointer;
          font: inherit; font-weight: 700;
        }
        button:hover { background: #115e59; }
        button:focus-visible { outline: 3px solid #5eead4; outline-offset: 2px; }
        .status { min-height: 18px; margin: 9px 0 0; color: #334155; font-size: 12px; }
      </style>
      <section class="panel" aria-label="HMIS blank zero filler">
        <p class="title">HMIS blank zero filler</p>
        <p class="note">Fills blank month values across the Part tabs. Existing values and Remarks stay unchanged. Form data stays in this browser; this extension does not send or save it. Review before submitting.</p>
        <button type="button">Fill blank month values with 0</button>
        <p class="status" role="status" aria-live="polite"></p>
      </section>
    `;

    const button = shadow.querySelector("button");
    const status = shadow.querySelector(".status");
    button.addEventListener("click", async () => {
      button.disabled = true;
      status.textContent = "Checking the Part tabs…";
      const { filled, sections, stats } = await fillAllSections(status);
      button.disabled = false;
      status.textContent = sections
        ? filled
          ? `Filled ${filled} blank field${filled === 1 ? "" : "s"} across ${sections} sections. Review before submitting.`
          : `0 filled: ${stats.inputs} month-column inputs scanned; ${stats.blanks} blank, ${stats.locked} locked, ${stats.hidden} hidden. Check the extension's site access and reload the page if needed.`
        : "No monthly indicator table found. Open the data-entry form and try again.";
    });

    document.documentElement.append(host);
  }

  const routeWatcher = new MutationObserver(mountControl);
  routeWatcher.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener("hashchange", () => {
    if (!onTargetPage()) document.getElementById(HOST_ID)?.remove();
    else mountControl();
  });
  mountControl();
})();
