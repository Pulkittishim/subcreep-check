"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const E=require("./dist/engine"), fixture=require("./dist/sample");
const fs=require("node:fs"), path=require("node:path");
const fixtureDir=__dirname;
const layouts=JSON.parse(fs.readFileSync(path.join(fixtureDir,"layouts.json"),"utf8"));
test("punctuation in bank memos preserves CSV and TSV columns and source rows",()=>{
  for(const separator of [",",";","\t"]){
    const other=separator===","?";":",";
    for(const declared of [false,true]){
      const header=["Date","Description","Amount","Memo"].map(x=>'"'+x+'"').join(separator);
      const dates=["2026-01-15","2026-02-15","2026-03-15"];
      const rows=dates.map(d=>[d,"Copper Finch","-9.99",["monthly","north","counter","pickup","paid"].join(other)].join(separator));
      const preamble=declared?"sep="+separator+"\r\n":"Statement export\r\n";
      const parsed=E.parseCSV(preamble+[header,...rows].join("\r\n"));
      assert.deepEqual(parsed.headers,["Date","Description","Amount","Memo"]);
      assert.deepEqual(parsed.rows.map(r=>r.line),[3,4,5]);
      const mapping=E.suggest(parsed.headers);
      assert.equal(E.analyze(parsed,{...mapping,sign:"negative"}).annual,11988);
    }
  }
});
test("headerless transactions and blank preambles survive delimiter ties",()=>{
  const rows=["12/01/2025","01/01/2026","02/01/2026"].map(date=>[date,"-2.59","*","1234","ACME, NORTH"].join(";"));
  const p=E.parseCSV(rows.join("\r\n"));
  assert.equal(p.headerless,true);
  assert.deepEqual(p.rows.map(r=>r.line),[1,2,3]);
  assert.equal(E.analyze(p,E.suggest(p.headers,"Wells Fargo")).annual,3108);
  const single=E.parseCSV(rows[0]);
  assert.equal(single.headerless,true);
  assert.equal(single.rows.length,1);
  assert.equal(single.rows[0].cells.length,5);
  const blanks="\r\n".repeat(36);
  const filed=E.parseCSV(blanks+"Date;Amount;Description\r\n20260101;-2.59;ACME, NORTH");
  assert.deepEqual(filed.headers,["Date","Amount","Description"]);
  assert.equal(filed.rows[0].line,38);
});
for(const layout of layouts){
  test("synthetic published export layout: "+layout.issuer,()=>{
    const text=E.decodeCSV(fs.readFileSync(path.join(fixtureDir,layout.file)));
    const file=E.parseCSV(text),mapping=E.suggest(file.headers,layout.hint);
    assert.equal(mapping.bank,layout.issuer);
    const result=E.analyze(file,mapping);
    assert.equal(result.expenses,3);
    assert.equal(result.credits,1);
    assert.equal(result.recurring.length,1);
    assert.equal(result.recurring[0].merchant,"COPPER FINCH STUDIO");
    assert.equal(result.annual,17400);
    assert.equal(result.duplicates.length,0);
    assert.equal(result.hikes.length,0);
  });
}
test("compact year-first and explicit DMY dates preserve local calendar and leap-year rules",()=>{
  assert.equal(E.parseDate("20240229").date,"2024-02-29");
  assert.equal(E.parseDate("31/12/2026","dmy").date,"2026-12-31");
  assert.throws(()=>E.parseDate("20260229"),/calendar/);
  assert.throws(()=>E.parseDate("31/12/2026","mdy"),/calendar/);
});
test("decode only valid UTF-8 or BOM-marked UTF-16; preserve Unicode names and cents",()=>{
  const src="Date,Description,Amount\n20261101,Café 月光,-12.04";
  const le=Buffer.from(src,"utf16le");
  for(const input of [Buffer.from(src,"utf8"),Buffer.concat([Buffer.from([0xef,0xbb,0xbf]),Buffer.from(src)]),Buffer.concat([Buffer.from([0xff,0xfe]),le]),Buffer.concat([Buffer.from([0xfe,0xff]),Buffer.from(le).swap16()])]){
    const decoded=E.decodeCSV(input);
    assert.equal(decoded,src);
    assert.equal(run(decoded,{sign:"negative"}).observedSpend[0].amount,1204);
  }
  assert.throws(()=>E.decodeCSV(Buffer.from([0xff,0xcd,0xff])),/UTF-8/);
  assert.throws(()=>E.decodeCSV(Buffer.from([0xff,0xfe,0x12])),/UTF-8/);
});
test("descriptor families preserve named counterparties and suppress anonymous marketplace renewals",()=>{
  const rows=[];
  for(const d of ["20260901","20261001","20261101"]){
    for(const name of ["AMZN MKTP US*ORD123","APPLE.COM/BILL 866-555-0100 CA","PAYPAL *NORTH STUDIO","PAYPAL *SOUTH STUDIO","SQ *WHITE HILL","SQ *GREEN HILL"])
      rows.push([d,name,-10].join(","));
  }
  const result=custom(rows);
  assert.equal(result.expenses,18);
  assert.deepEqual(result.recurring.map(r=>r.merchant).sort(),["PAYPAL NORTH STUDIO","PAYPAL SOUTH STUDIO","SQ GREEN HILL","SQ WHITE HILL"]);
  assert.equal(result.annual,48000);
});
function run(text,changes={},hint=""){
  const p=E.parseCSV(text);return E.analyze(p,{...E.suggest(p.headers,hint),...changes});
}
function custom(rows){
  return run(["Date,Description,Amount",...rows].join("\n"),{sign:"negative"});
}
test("USD cent arithmetic stays exact, including sub-dollar increases, grouped dollars and returns",()=>{
  for(const [s,c] of [["0.10",10],["(1,234.56)",-123456],["-$12.34",-1234],["+3.5",350],["9,876,543,210.99",987654321099]]){
    assert.equal(E.moneyCents(s),c);
  }
  for(const s of ["3.599","1,23","123abc","=5","--2","€45","$1,00","(−2)"]){assert.throws(()=>E.moneyCents(s));}
  assert.equal(E.moneyCents("€14.30","EUR"),1430);
  const r=custom(["2026-01-02,Wren,-0.10","2026-02-02,Wren,-0.10","2026-03-02,Wren,-0.11"]);
  assert.equal(r.annual,132);assert.equal(r.hikes[0].extraAnnual,12);assert.equal(r.hikes[0].percent,"10.00%");
});
test("normalization removes labeled card/store/date noise but preserves ordinary merchant number identities",()=>{
  assert.equal(E.normalizeMerchant("POS DEBIT 10/15/26 Meadow & Oak STORE #044 CARD ENDING 8831"),"MEADOW OAK");
  assert.equal(E.normalizeMerchant("CHECKCARD RECURRING MEADOW & OAK **8831"),"MEADOW OAK");
  assert.equal(E.normalizeMerchant("Studio 54"),"STUDIO 54");assert.equal(E.normalizeMerchant("7-Eleven"),"7 ELEVEN");
  assert.equal(E.normalizeMerchant("月光カフェ"),"月光カフェ");
});
test("CSV material preserves raw source lines, quotes, UTF-8 BOM, headerless first transaction and prologues",()=>{
  const p=E.parseCSV('\uFEFF"Date","Merchant","Amount"\r\n"12/01/2025","Apple, ""Pear""\r\nCafe","-2.00"\r\n2026-01-01,B,-1');
  assert.equal(p.rows[0].cells[1],'Apple, "Pear"\r\nCafe');assert.equal(p.rows[1].line,4);
  const w=E.parseCSV("12/01/2025,-2.59,*,1234,ACME\n01/01/2026,-2.59,*,1234,ACME");
  assert.equal(w.headerless,true);assert.equal(w.rows.length,2);
  assert.equal(E.suggest(w.headers).bank,"Wells Fargo");
  const boa=E.parseCSV("Account activity\nOpening Balance,200\nDate,Description,Amount,Running Bal.\n01/04/2026,A,-4.60,195.40");
  assert.equal(E.suggest(boa.headers).bank,"Bank of America");assert.equal(boa.rows[0].line,4);
  assert.equal(E.parseCSV("Date;Description;Amount\n2026-02-15;Café;-12.02").headers.length,3);
  for (const file of ["","one,\u0000two", 'Date,Amount\n"oops,-10'])assert.throws(()=>E.parseCSV(file));
});
test("issuer layouts map known source conventions while requiring confirmation for unknown signs",()=>{
  const records=[
    ["Chase","Transaction Date,Post Date,Description,Category,Type,Amount,Memo","negative","2026-01-02,2026-01-03,Tree,Goods,Sale,-2.25,"],
    ["American Express","Date,Description,Card Member,Account #,Amount","positive","01/02/2026,Tree,Member,1234,2.25"],
    ["Capital One","Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit","split","01/02/2026,01/03/2026,3242,Tree,Goods,2.25,"],
    ["Bank of America","Date,Description,Amount,Running Bal.","negative","01/02/2026,Tree,-2.25,88.40"],
    ["Citibank","Status,Date,Description,Debit,Credit,Member Name","split","Cleared,01/02/2026,Tree,2.25,,Member"],
    ["Wells Fargo","Date,Amount,Account marker,Check number,Description","negative","01/02/2026,-2.25,*,,Tree"],
    ["Apple Card","Transaction Date,Clearing Date,Description,Merchant,Category,Type,Amount (USD),Purchased By","positive","01/02/2026,01/03/2026,Tree LL,Tree,Shopping,Purchase,2.25,Member"],
    ["PayPal","Date,Time,Time Zone,Name,Type,Status,Currency,Gross,Fee,Net,Balance Impact","negative","01/02/2026,01:11,EST,Tree,Subscription Payment,Completed,USD,-2.25,0,-2.25,Debit"]
  ];
  for(const [bank,headers,sign,row] of records){
    const p=E.parseCSV(headers+"\n"+row);
    const m=E.suggest(p.headers);
    assert.equal(m.bank,bank);assert.equal(m.sign,sign);
    const r=E.analyze(p,m);assert.equal(r.expenses,1,bank);assert.equal(r.observedSpend[0].amount,225);
  }
  const p=E.parseCSV("Custom Date,Title,Amount\n2026-01-02,Tree,2.25");
  assert.equal(E.suggest(p.headers).sign,"choose");assert.throws(()=>E.analyze(p,E.suggest(p.headers)),/Choose/);
  const c=E.analyze(p,{...E.suggest(p.headers),date:0,merchant:1,amount:2,sign:"positive"});
  assert.equal(c.expenses,1);
});
test("Citi signed credit-column refunds stay credits and ambiguous BofA card amount signs require confirmation",()=>{
  const p=E.parseCSV("Status,Date,Description,Debit,Credit\nCleared,01/04/2026,Maple,8.95,\nCleared,01/05/2026,Maple,,-8.95\nCleared,01/06/2026,Maple,2.50,-3.50");
  const mapping=E.suggest(p.headers), report=E.analyze(p,mapping);
  assert.equal(mapping.bank,"Citibank");assert.equal(report.expenses,1);
  assert.equal(report.credits,1);assert.equal(report.skipped.length,1);
  assert.equal(E.suggest(["Posted Date","Reference Number","Payee","Address","Amount"]).sign,"choose");
});
test("date order is confirmed and impossible dates, mixed currency and non-final rows never become purchases",()=>{
  assert.equal(E.parseDate("02/03/26","mdy").date,"2026-02-03");
  assert.equal(E.parseDate("02/03/26","dmy").date,"2026-03-02");assert.throws(()=>E.parseDate("02/29/26"));
  const text="Date,Description,Amount,Currency,Status\n2026-01-01,A,-4.50,USD,Completed\n2026-02-01,A,-4.50,CAD,Completed\n2026-03-01,A,-4.50,USD,Pending";
  assert.throws(()=>run(text,{sign:"negative"}),/multiple currencies/);
  const r=run(text,{sign:"negative",currencyCode:"USD"});assert.equal(r.expenses,1);assert.equal(r.skipped.length,2);
  const split=run("Date,Description,Debit,Credit\n2026-01-01,A,2.00,2.00\n2026-01-02,B,,3.00\n2026-01-03,C,5.20,");
  assert.equal(split.expenses,1);assert.equal(split.credits,1);assert.equal(split.skipped.length,1);
  const typed=run("Date,Name,Amount,Debit/Credit\n2026-01-02,A,12.50,DR\n2026-01-03,B,4.00,CR");
  assert.equal(typed.expenses,1);assert.equal(typed.credits,1);
});
test("synthetic statement identifies nine plans, three sustained hikes, an annual renewal and a single duplicate",()=>{
  const p=E.parseCSV(fixture.csv),r=E.analyze(p,E.suggest(p.headers));
  assert.equal(r.expenses,127);assert.equal(r.credits,1);assert.equal(r.skipped.length,0);
  assert.equal(r.annual,201464);assert.equal(r.recurring.length,9);
  assert.deepEqual(r.hikes.map(h=>[h.oldAmount,h.newAmount,h.percent,h.extraAnnual]),
    [[1999,2999,"50.03%",12000],[4400,4900,"11.36%",6000],[1549,1799,"16.14%",3000]]);
  assert.equal(r.duplicates.length,1);assert.equal(r.duplicates[0].merchant,"CINEMA HARBOR");
  assert.equal(r.duplicates[0].amount,1799);assert.deepEqual(r.duplicates[0].dates,["2026-10-03","2026-10-04"]);
  assert.ok(r.duplicates[0].rows.every(row=>row.raw.includes("CARD ENDING 8242")));
  assert.deepEqual(r.recurring.filter(x=>x.cadence==="annual").map(x=>x.annual),[11900]);
  assert.deepEqual(r.recurring.filter(x=>x.cadence==="quarterly").map(x=>x.annual),[15600]);
  assert.equal(r.categories.reduce((n,r)=>n+r.annual,0),r.annual);
  assert.ok(r.top.every((row,i)=>!i || r.top[i-1].annual>=row.annual));
  assert.equal(r.observedSpend.some(x=>x.name==="ORCHARD GROCERY"),true);
  assert.equal(r.recurring.some(x=>x.merchant==="ORCHARD GROCERY"),false);
});
test("only verified annual cadence enters recurring projection; standalone annual label is a review candidate",()=>{
  const r=custom(["2026-05-21,Ramble Annual Membership,-119.00"]);
  assert.equal(r.annual,0);assert.equal(r.recurring.length,0);assert.equal(r.annualCandidates.length,1);
  const old=custom(["2025-01-03,A,-9.99","2025-02-03,A,-9.99","2025-03-03,A,-9.99","2025-12-31,B,-5"]);
  assert.equal(old.annual,0);
  const falling=custom(["2025-01-03,A,-10","2025-02-03,A,-10","2025-03-03,A,-9"]);
  assert.equal(falling.hikes.length,0);
});
test("raw Description survives an independent merchant mapping; duplicates require same cent amount within three days",()=>{
  const r=run("Date,Description,Merchant,Amount\n2026-05-01,POS TREE REF 422,Tree,-4.10\n2026-05-04,TREE REF 423,Tree,-4.10\n2026-05-12,TREE REF 424,Tree,-4.10\n2026-05-13,TREE REF 425,Tree,-4.11",{sign:"negative"});
  assert.equal(r.duplicates.length,1);assert.equal(r.duplicates[0].rows[0].raw,"POS TREE REF 422");
  assert.equal(r.expenses,4);assert.equal(r.annual,0);
});
test("finite input bounds reject overly long values and ambiguous mapped columns",()=>{
  assert.throws(()=>E.moneyCents("123456789012345.99"));
  const p=E.parseCSV("Date,Description,Amount\n2026-01-03,A,-1");
  assert.throws(()=>E.analyze(p,{...E.suggest(p.headers),merchant:0,sign:"negative"}),/distinct/);
});

test("a bare processor or support phone is never projected as one merchant",()=>{
  const names=["PAYPAL *402-935-7733","PAYPAL INST XFER","SQ *GOSQ.COM","PAYPAL *STUDIO 54","SQ *STUDIO 12"];
  const rows=["2026-01-02","2026-02-02","2026-03-02"].flatMap(d=>names.map(n=>[d,n,-10].join(",")));
  const r=custom(rows);
  assert.equal(r.expenses,15);
  assert.deepEqual(r.recurring.map(x=>x.merchant).sort(),["PAYPAL STUDIO 54","SQ STUDIO 12"]);
  assert.equal(r.duplicates.length,0);
});

test("statement currency signs before or after the symbol preserve direction exactly once",()=>{
  for(const [text,cents] of [["$-19.23",-1923],["$+19.23",1923],["($19.23)",-1923],["-$19.23",-1923]]){
    assert.equal(E.moneyCents(text),cents);
  }
  for(const text of ["-$-19.23","+$-19.23","($-19.23)","(+19.23)"]){
    assert.throws(()=>E.moneyCents(text));
  }
});

test("a trade with a purchase action and symbol cannot become a brokerage card subscription",()=>{
  const header="Date,Action,Symbol,Description,Quantity,Price,Fees & Comm,Amount";
  const rows=["01/05/2026","02/05/2026","03/05/2026"].flatMap(d=>[
    [d,"Purchase","FUND","Sample Index Fund",1,50,"",-50].join(","),
    [d,"Visa Debit","","Community Gym","","","",-25].join(",")
  ]);
  const r=run([header,...rows].join("\n"));
  assert.equal(r.expenses,3);
  assert.equal(r.skipped.length,3);
  assert.equal(r.annual,30000);
  assert.equal(r.recurring[0].merchant,"COMMUNITY GYM");
});

test("a later settled brokerage trade establishes the statement end for stale card charges",()=>{
  const csv=["Date,Action,Symbol,Description,Quantity,Price,Fees & Comm,Amount",
    ...["01/05/2025","02/05/2025","03/05/2025"].map(d=>d+",Visa Debit,,Community Gym,,,,-25"),
    "11/05/2026,Buy,FUND,Sample Index Fund,1,50,,-50"].join("\n");
  const r=run(csv);
  assert.equal(r.through,"2026-11-05");
  assert.equal(r.annual,0);
});

test("multi-account brokerage exports must be separated before grouping merchants",()=>{
  const file="Run Date,Account,Action,Symbol,Description,Amount\n01/02/2026,Cash A,Debit Card Purchase,,Community Gym,-10\n01/03/2026,Cash B,Debit Card Purchase,,Community Gym,-10";
  assert.throws(()=>run(file),/one brokerage account/);
});

test("two unlabeled annual visits at unrelated prices do not project an annual subscription",()=>{
  const r=custom(["2025-05-10,Corner Store,-12.10","2026-05-10,Corner Store,-179.03"]);
  assert.equal(r.annual,0);
  assert.equal(r.hikes.length,0);
  const verified=custom(["2025-05-10,Corner Store annual renewal,-12.10","2026-05-10,Corner Store annual renewal,-15"]);
  assert.equal(verified.annual,1500);
});

test("PayPal memo-only activity cannot duplicate the balance-affecting purchase",()=>{
  const text=["Date,Time Zone,Name,Type,Status,Currency,Gross,Net,Balance Impact",
    "01/02/2026,EST,Studio,Subscription Payment,Completed,USD,-15,-15,Debit",
    "01/02/2026,EST,Studio,Subscription Payment,Completed,USD,-15,-15,Memo",
    "01/03/2026,EST,Studio,Payment Refund,Completed,USD,15,15,Credit"].join("\n");
  const r=run(text);
  assert.equal(r.expenses,1);
  assert.equal(r.credits,1);
  assert.equal(r.skipped.length,1);
  assert.equal(r.duplicates.length,0);
});
