"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const E=require("./dist/engine");
const ex=require("./dist/exports");
const fixture=require("./dist/sample");
const p=E.parseCSV(fixture.csv),r=E.analyze(p,E.suggest(p.headers));
test("chosen renewals use cent-exact annual costs, and selecting none keeps the full checklist",()=>{
  const rows=ex.ranked(r),chosen=new Set([rows[0],rows[2]]);
  const savings=ex.scenario(r,chosen);
  assert.equal(savings.annual,rows[0].annual+rows[2].annual);
  assert.deepEqual(savings.rows,[rows[0],rows[2]]);
  assert.equal(ex.scenario(r,new Set()).annual,0);
  const subset=ex.checklist(r,chosen);
  assert.ok(subset.includes(rows[0].merchant)&&!subset.includes(rows[1].merchant));
  assert.ok(subset.includes("Potential annual savings")&&subset.includes(ex.money(savings.annual)));
  assert.ok(ex.checklist(r).includes(rows[1].merchant));
  assert.equal(Object.hasOwn(ex.cardStats(r),"savings"),false);
  assert.equal(ex.cardStats(r,false,savings.annual).savings,ex.money(savings.annual));
  assert.equal(Object.hasOwn(ex.cardStats(r,false,savings.annual),"names"),false);
});
test("foreign or outdated selections add no costs, and unsafe annual amounts are rejected",()=>{
  assert.deepEqual(ex.scenario(r,new Set([{}])),{rows:[],annual:0});
  const row={merchant:"A",annual:Number.MAX_SAFE_INTEGER},row2={merchant:"B",annual:1};
  assert.throws(()=>ex.scenario({recurring:[row,row2]},new Set([row,row2])),/range/);
});
