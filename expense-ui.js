/* Loaded only on expense review pages. All file and print handling is local. */
globalThis.SubExpenseUI = function (report, root, download) {
  "use strict";
  const {categories, statuses, disclaimer, review, totals, windowRows, csv} = SubExpense;
  const rows = review(report);
  totals(rows); // Reject unsafe totals before rendering or enabling edits.
  const years = [...new Set(rows.map(r => r.date.slice(0, 4)))].sort().reverse();
  let year = "2026", page = 0;
  const perPage = 25;
  function node(tag, value, className) {
    const el = document.createElement(tag);
    if (value !== undefined) el.textContent = value;
    if (className) el.className = className;
    return el;
  }
  function button(text, action) {
    const el = node("button", text, "secondary"); el.type = "button";
    el.addEventListener("click", action); return el;
  }
  function choice(caption, options, value, change) {
    const label = node("label", caption), select = node("select");
    for (const [key, text] of options) select.add(new Option(text, key));
    select.value = value;
    select.addEventListener("change", () => change(select.value));
    label.append(select); return label;
  }
  const money = v => SubExport.money(v, report.currency);
  const selected = () => windowRows(rows, year);
  const period = () => year === "all" ? "All statement years" : year;
  const yearsForMenu = [...new Set(["2026", ...years])].sort().reverse();
  const periodMenu = choice("Review year", [...yearsForMenu.map(y => [y,y]), ["all","All statement years"]], year, value => {
    year = value; page = 0; render();
  });
  const heading = node("h2", "Your expense review");
  const summary = node("div", undefined, "review-totals");
  const groups = node("div", undefined, "review-groups");
  const ledger = node("div", undefined, "review-ledger");
  const groupBox = node("details"); groupBox.append(node("summary", "Amounts by review category"), groups);
  const prev = button("Previous rows", () => {page--; render(); pagerText.focus();});
  const next = button("Next rows", () => {page++; render(); pagerText.focus();});
  const pager = node("div", undefined, "review-pager"), pagerText = node("p"); pagerText.tabIndex = -1;
  pager.append(prev,pagerText,next);
  const controls = node("div", undefined, "actions");
  controls.append(button("Download Tax-Prep Summary CSV", () => {
    download(new Blob([csv(selected(), report, year, SubExport.formulaSafe)], {type:"text/csv;charset=utf-8"}), "tax-prep-summary-" + year + ".csv");
  }), button("Print / save PDF", () => window.print()));
  const exclusion = "This is gross spending. The source file contains " + report.credits + " omitted credit/refund rows and " + report.skipped.length + " skipped rows. Check reimbursements, transfers and mixed-use purchases against your records.";
  root.append(heading,node("p",disclaimer),periodMenu,summary,groupBox,node("h3","Review the purchases"),node("p","Every purchase starts in Needs review. Use receipts and business purpose to classify it. Flags highlight rows for inspection and leave both amounts intact."),ledger,pager,controls,node("p",exclusion));
  if (report.skipped.length) {
    const details = node("details"); details.append(node("summary","Inspect skipped source rows"));
    for (const r of report.skipped.slice(0,100)) details.append(node("p","Row " + r.line + " · " + r.reason));
    if (report.skipped.length > 100) details.append(node("p","Showing the first 100 skipped rows in source order."));
    root.append(details);
  }
  function groupTable(result) {
    const table = node("table"), caption = node("caption","Amounts by review category");
    const header = node("tr");
    for (const t of ["Category", ...statuses]) header.append(node("th",t));
    table.append(caption,header);
    for (const [category, values] of result.groups) {
      if (!values.some(v => v > 0)) continue;
      const line = node("tr"); line.append(node("th",category));
      for (const value of values) line.append(node("td",money(value)));
      table.append(line);
    }
    return table;
  }
  function updateTotals(visible) {
    const result = totals(visible);
    summary.replaceChildren();
    statuses.forEach((status,i) => {
      const part = node("div"); part.append(node("span",status),node("strong",money(result.overall[i]))); summary.append(part);
    });
    groups.replaceChildren(groupTable(result));
  }
  function render() {
    const visible = selected(), offset = perPage * page;
    updateTotals(visible);
    ledger.replaceChildren();
    if (!visible.length) ledger.append(node("p","No mapped purchases in this period. Check the year and your purchase-sign selection."));
    for (const r of visible.slice(offset,offset + perPage)) {
      const card = node("article",undefined,"review-entry"), id = node("div");
      id.append(node("small",r.date + " · Source row " + r.line),node("strong",r.raw),node("small","Statement category · " + r.category));
      if (r.flags.length) id.append(node("span",r.flags.join(" · "),"review-signal"));
      const inputs = node("div",undefined,"review-choices");
      inputs.append(choice("Review category",categories.map(v => [v,v]),r.group,v => {r.group=v;updateTotals(visible);}),
        choice("Decision",statuses.map(v => [v,v]),r.status,v => {r.status=v;updateTotals(visible);}));
      card.setAttribute("aria-label","Transaction row " + r.line);
      card.append(id,node("b",money(r.amount)),inputs); ledger.append(card);
    }
    prev.disabled = page===0;
    next.disabled = offset+perPage >= visible.length;
    pagerText.textContent = visible.length ? "Rows " + (offset+1) + "–" + Math.min(offset+perPage,visible.length) + " of " + visible.length : "0 rows";
  }
  function print(target) {
    const visible = selected();
    target.replaceChildren(node("h1","Tax-prep expense summary"),node("p",period() + " · " + report.currency),node("p",disclaimer),groupTable(totals(visible)),node("p",exclusion),node("h2","Reviewed purchase register"));
    const list = node("ol");
    for (const r of visible) list.append(node("li",[r.date, "row "+r.line, r.raw, money(r.amount),r.group,r.status,...r.flags].join(" · ")));
    target.append(list);
  }
  root.hidden=false; document.body.classList.add("has-report"); render();
  return {print};
};

