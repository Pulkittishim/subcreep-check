"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const engine = require("./dist/engine.js");
const expense = require("./dist/expense.js");
const {formulaSafe} = require("./dist/exports.js");
const file = [
  "Date,Description,Amount,Category",
  "2025-12-10,DESIGN APP,-9.99,Software",
  "2026-01-10,DESIGN APP,-9.99,Software",
  "2026-02-10,DESIGN APP,-12.99,Software",
  "2026-02-11,DESIGN APP,-12.99,Software",
  "2026-02-12,=UNRECOGNIZED,-0.01,Uncategorized",
  "2026-02-13,Hotel credit,5.00,Travel",
  "not-a-date,Unknown,-1.00,Travel"
].join("\r\n");
function result() {
  const parsed = engine.parseCSV(file);
  return engine.analyze(parsed, {...engine.suggest(parsed.headers),sign:"negative"}, {includeRows:true});
}
test("expense year filter, exact totals, human-selected categories and gross-only exclusions",() => {
  const r = result(), rows = expense.review(r);
  const year = expense.windowRows(rows,"2026");
  assert.equal(r.skipped.length,1); assert.equal(r.credits,1);
  assert.equal(year.length,4); assert.equal(expense.windowRows(rows,"all").length,5);
  assert.equal(year[0].group,"Software"); assert.equal(year.at(-1).group,"Other / review");
  assert.deepEqual(expense.totals(year).overall,[3598,0,0]);
  year[0].status="Potentially deductible"; year[0].group="Business services"; year.at(-1).status="Personal";
  const sums=expense.totals(year);
  assert.deepEqual(sums.groups.get("Business services"),[0,999,0]);
  assert.deepEqual(sums.overall,[2598,999,1]);
  assert.throws(()=>expense.totals([{...year[0],amount:Number.MAX_SAFE_INTEGER},year[0]]),/too large/);
});
test("duplicate and subscription signals retain exact source rows and do not auto classify",() => {
  const rows=expense.review(result());
  assert.ok(rows[1].flags.includes("Recurring · monthly"));
  assert.ok(rows[2].flags.includes("Price increase"));
  for(const i of [2,3])assert.ok(rows[i].flags.includes("Possible duplicate"));
  assert.equal(rows[3].flags.includes("Recurring · monthly"),false);
  assert.ok(rows.every(r => r.status==="Needs review"));
});
test("tax prep CSV keeps source amounts, working-paper subtotals, withheld credits and formula-safe text",() => {
  const report=result(),rows=expense.windowRows(expense.review(report),"2026");
  rows[0].status="Potentially deductible";
  const csv=expense.csv(rows,report,"2026",formulaSafe);
  assert.match(csv,/"Subtotal","2026","","","","","Software","Potentially deductible","","USD","9\.99"/);
  assert.match(csv,/"Transaction","2026","6","2026-02-12","'=UNRECOGNIZED"/);
  assert.match(csv,/1 credits\/refunds and 1 skipped rows/);
  assert.ok(csv.includes(expense.disclaimer));
  assert.equal((csv.match(/"Transaction",/g)||[]).length,4);
});

