/* Expense suggestions and review exports. Statement rows live only in this tab. */
(function () {
  "use strict";
  const categories = ["Software", "Travel", "Supplies", "Business services", "Other / review"];
  const statuses = ["Needs review", "Potentially deductible", "Personal"];
  const disclaimer = "Organizational helper only — not tax advice; review with your accountant";
  const sources = [
    /\b(software|saas|cloud storage|hosting|github|adobe|figma|dropbox|zoom|microsoft 365|google workspace)\b/i,
    /\b(travel|hotel|lodging|rail|airline|airlines|amtrak|marriott|hilton|uber|lyft)\b/i,
    /\b(supplies|stationery|staples|office depot|printer ink|paper store)\b/i,
    /\b(business services|professional services|bookkeeping|accounting|legal services|coworking|shipping|postage)\b/i
  ];
  function categoryFor(row) {
    const at = sources.findIndex(re => re.test(row.category) || re.test(row.raw));
    return at < 0 ? categories.at(-1) : categories[at];
  }
  function review(report) {
    const flags = new Map();
    function mark(line, flag) {
      if (!flags.has(line)) flags.set(line, new Set());
      flags.get(line).add(flag);
    }
    for (const pair of report.duplicates) for (const r of pair.rows) mark(r.line, "Possible duplicate");
    const increases = new Map(report.hikes.map(h => [h.merchant, h.date]));
    for (const series of report.recurring) {
      for (const r of series.rows) {
        mark(r.line, "Recurring · " + series.cadence);
        if (increases.has(series.merchant) && r.date >= increases.get(series.merchant)) mark(r.line, "Price increase");
      }
    }
    return report.rows.map(r => ({...r, group: categoryFor(r), status: statuses[0], flags: [...(flags.get(r.line) || [])]}));
  }
  function add(a, b) {
    const value = a + b;
    if (!Number.isSafeInteger(value)) throw Error("The combined amount is too large. Split this statement into smaller files.");
    return value;
  }
  function totals(rows) {
    const groups = new Map(categories.map(k => [k, [0, 0, 0]]));
    const overall = [0, 0, 0];
    for (const r of rows) {
      const index = statuses.indexOf(r.status), values = groups.get(r.group);
      overall[index] = add(overall[index], r.amount);
      values[index] = add(values[index], r.amount);
    }
    return {groups, overall};
  }
  function decimal(cents) {
    return Math.floor(cents / 100) + "." + String(cents % 100).padStart(2, "0");
  }
  function windowRows(rows, year) {
    return year === "all" ? rows : rows.filter(r => r.date.startsWith(year + "-"));
  }
  function csv(rows, report, year, escape) {
    const {groups} = totals(rows);
    const lines = [["Record type","Period","Source row","Date","Description","Bank category","Review category","Decision","Signals / notes","Currency","Amount"]];
    const push = (type, line, date, label, bank, group, status, note, amount) =>
      lines.push([type, year, line, date, label, bank, group, status, note, report.currency, amount]);
    push("Scope", "", "", "", "", "", "", disclaimer, "");
    push("Scope", "", "", "", "", "", "", "Gross spending only. All-file exclusions: " + report.credits + " credits/refunds and " + report.skipped.length + " skipped rows. Reconcile refunds, transfers, and mixed-use expenses separately.", "");
    for (const [group, values] of groups) for (let i = 0; i < statuses.length; i++) {
      if (values[i]) push("Subtotal", "", "", "", "", group, statuses[i], "", decimal(values[i]));
    }
    for (const r of rows) push("Transaction", r.line, r.date, r.raw, r.category, r.group, r.status, r.flags.join(" | "), decimal(r.amount));
    return "\uFEFF" + lines.map(v => v.map(escape).join(",")).join("\r\n") + "\r\n";
  }
  const api = {categories, statuses, disclaimer, review, totals, windowRows, csv};
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof globalThis !== "undefined") globalThis.SubExpense = api;
})();

