(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const {money,ranked,scenario,cardStats,draw,checklist}=SubExport;
  const tag=(kind,text,cls)=>{const el=document.createElement(kind);if(text!==undefined)el.textContent=text;if(cls)el.className=cls;return el;};
  const btn=(id,title,handler,cls="secondary")=>{const b=tag("button",title,cls);b.type="button";b.id=id;b.addEventListener("click",handler);return b;};
  const fields={date:"Date",merchant:"Merchant / description",amount:"Signed amount",debit:"Debit or withdrawal",credit:"Credit or deposit",type:"Transaction type",currency:"Currency column",category:"Category"};
  const banks=["Custom", ...SubEngine.bankNames];
  let parsed=null,report=null,mapping=null,source="",generation=0;
  const blobs=new Set();
  const selected=new Set();
  const mode=document.getElementById("analyzer").dataset.mode || "";
  let expenseView=null;
  const notify=s=>{$("status").textContent=s;};
  function discardReport(){
    report=null;expenseView=null;selected.clear();
    document.body.classList.remove("has-report");
    const canvas=$("card");if(canvas){canvas.width=1;canvas.height=1;}
    $("results").replaceChildren();$("results").hidden=true;$("print-sheet").replaceChildren();
    for(const url of blobs)URL.revokeObjectURL(url);blobs.clear();
  }
  function clearAll(message="Statement data cleared from this tab."){
    ++generation;discardReport();parsed=null;mapping=null;source="";$("clear").hidden=true;
    $("mapping").replaceChildren();$("mapping").hidden=true;$("file").value="";notify(message);
  }
  function jump(el){el.scrollIntoView({block:"start",behavior:"instant"});}
  function select(key,caption,pairs,value,change){
    const field=tag("label",caption),s=tag("select");s.name=key;
    for(const [v,t] of pairs) s.append(new Option(t,String(v)));
    s.value=String(value??"");s.addEventListener("change",()=>change(s.value));field.append(s);return field;
  }
  function preview(){
    const wrap=tag("div",undefined,"peek"),table=tag("table"),header=tag("tr"),map=Object.keys(fields).filter(k=>mapping[k]>=0&&
      (mapping.sign==="split"?k!=="amount":!["debit","credit"].includes(k))&&["date","merchant","amount","debit","credit","type"].includes(k));
    map.forEach(k=>header.append(tag("th",fields[k])));table.append(header);
    parsed.rows.slice(0,2).forEach(row=>{const tr=tag("tr");map.forEach(k=>tr.append(tag("td",row.cells[mapping[k]]??"")));table.append(tr);});
    wrap.append(table);return wrap;
  }
  function showMapping(){
    $("clear").hidden=false;
    const panel=$("mapping"),active=panel.contains(document.activeElement)?document.activeElement.name:"";
    panel.hidden=false;panel.replaceChildren();
    panel.append(tag("h3","Confirm your columns"),tag("p",source+" · "+parsed.rows.length+" transaction rows. Compare the preview with a purchase you recognize before running the check."));
    const grid=tag("div",undefined,"fields");
    grid.append(select("bank","Statement format",banks.map(b=>[b,b]),mapping.bank,b=>{mapping=SubEngine.suggest(parsed.headers,b);mapping.bank=b;discardReport();showMapping();}));
    const signOptions=[["choose","Choose a convention"],["negative","Purchases are negative"],["positive","Purchases are positive"],["split","Separate debit and credit columns"],["type","Use transaction type for direction"]];
    grid.append(select("sign","Purchase sign",signOptions,mapping.sign,v=>{mapping.sign=v;discardReport();showMapping();}));
    grid.append(select("dateOrder","Date order",[["mdy","Month/day/year"],["dmy","Day/month/year"]],mapping.dateOrder,v=>{mapping.dateOrder=v;discardReport();}));
    for(const [k,title] of Object.entries(fields)){
      if((k==="debit"||k==="credit")&&mapping.sign!=="split" || k==="amount"&&mapping.sign==="split")continue;
      const options=[[-1,"Choose column / unused"],...parsed.headers.map((h,i)=>[i,(i+1)+". "+(h||"(blank)")])];
      grid.append(select(k,title,options,mapping[k],v=>{mapping[k]=Number(v);discardReport();showMapping();}));
    }
    const cur=tag("label","Currency to audit"),code=tag("input");code.name="currencyCode";code.maxLength=3;code.placeholder="USD or file currency";code.value=mapping.currencyCode||"";code.addEventListener("input",()=>{mapping.currencyCode=code.value.trim().toUpperCase();discardReport();});cur.append(code);grid.append(cur);
    panel.append(grid,preview(),btn("run","Confirm columns & run audit",()=>run(true),"primary"));
    if(active)grid.querySelector('[name="'+CSS.escape(active)+'"]')?.focus({preventScroll:true});
  }
  async function accept(file){
    clearAll("");const ticket=generation;
    if(!file)return;
    $("clear").hidden=false;
    try{
      if(!/\.csv$/i.test(file.name)||file.size>8*1024*1024)throw Error("Choose a CSV file up to 8 MiB.");
      const data=SubEngine.decodeCSV(await file.arrayBuffer());
      if(ticket!==generation)return;
      parsed=SubEngine.parseCSV(data);mapping=SubEngine.suggest(parsed.headers,document.body.dataset.bank);
      source=file.name;showMapping();notify("File opened locally. Confirm the amount direction and columns below.");jump($("mapping"));
    }catch(e){if(ticket===generation)clearAll("Could not open this file. "+e.message);}
  }
  function sample(){
    clearAll("");parsed=SubEngine.parseCSV(SubSample.csv);mapping=SubEngine.suggest(parsed.headers,"Chase");source="Synthetic 12-month statement";showMapping();run(true);
  }
  function panel(title,note){
    const p=tag("section",undefined,"panel");p.append(tag("h3",title));if(note)p.append(tag("p",note));$("results").append(p);return p;
  }
  function item(parent,title,desc){
    const el=tag("div",undefined,"row");el.append(tag("strong",title));if(desc)el.append(tag("small",desc));parent.append(el);return el;
  }
  function rawRows(parent,rows){
    const d=tag("details"),list=tag("div",undefined,"raw"),currency=report.currency;
    d.append(tag("summary","View "+rows.length+" source rows"));
    d.addEventListener("toggle",()=>{list.replaceChildren();if(d.open&&d.isConnected)for(const v of rows)list.append(tag("p",v.date+" · "+money(v.amount,currency)+" · "+v.raw+" (row "+v.line+")"));});
    d.append(list);parent.append(d);
  }
  function download(data,name){
    const url=URL.createObjectURL(data);blobs.add(url);const a=tag("a");a.href=url;a.download=name;a.click();
    setTimeout(()=>{URL.revokeObjectURL(url);blobs.delete(url);},1200);
  }
  function refreshPrint(){
    if(!report)return;
    if(expenseView){expenseView.print($("print-sheet"));return;}
    const el=$("print-sheet");el.replaceChildren(tag("h1","Subscription cancellation checklist"),tag("p","SubCreep Check · Ranked by annualized cost. Confirm renewal terms with each merchant."));
    const plan=scenario(report,selected);
    if(plan.rows.length)el.append(tag("p","Potential annual savings: "+money(plan.annual,report.currency)+"/yr. Selected renewals only."));
    const list=tag("ol");for(const v of plan.rows.length?plan.rows:ranked(report))list.append(tag("li",v.merchant+" — "+money(v.annual,report.currency)+"/year · "+v.cadence+" · latest "+money(v.amount,report.currency)));
    if(list.childElementCount)el.append(list);else el.append(tag("p","No qualifying recurring charges in this statement."));
  }
  window.addEventListener("beforeprint",refreshPrint);
  function summaries(){
    const out=$("results"),r=report,m=v=>money(v,r.currency);out.hidden=false;
    document.body.classList.add("has-report");
    out.append(tag("p","Statement findings","kicker"),tag("h2","Your recurring spend"),tag("p","Annualized from the latest charge on each active recurring pattern. Check the original rows before cancelling or disputing anything.","explain"));
    const metrics=tag("div",undefined,"kpis");
    for(const [val,label] of [[m(r.annual),"annualized spend"],[r.recurring.length,"recurring merchants"],[r.hikes.length,"price increases"],[r.duplicates.length,"possible duplicates"]]){const el=tag("div",undefined,"metric");el.append(tag("b",String(val)),tag("span",label));metrics.append(el);}
    out.append(metrics);
    const bills=panel("What if I cancel these?","Select recurring charges to estimate a full year at the latest rates. Your CSV and printable checklist include the selected charges. Leave every box clear for the full checklist.");
    const total=tag("output",undefined,"savings");total.id="annual-savings";total.setAttribute("aria-live","polite");total.textContent="Potential annual savings: "+m(0)+"/yr";bills.append(total);
    if(!r.recurring.length)bills.append(tag("p","No qualifying recurring pattern in the mapped expenses."));
    for(const v of ranked(r)){
      const el=tag("div",undefined,"row"),label=tag("label",undefined,"cancel-option"),toggle=tag("input");toggle.type="checkbox";
      label.append(toggle,tag("strong",v.merchant+" · "+m(v.annual)+"/yr"));
      el.append(label,tag("small",v.cadence+" · latest "+m(v.amount)+" · "+v.category));bills.append(el);rawRows(el,v.rows);
      toggle.addEventListener("change",()=>{
        if(toggle.checked)selected.add(v);else selected.delete(v);
        total.textContent="Potential annual savings: "+m(scenario(r,selected).annual)+"/yr";
        paint();
      });
    }
    const hikes=panel("Silent price increases","The latest higher charge is compared with the earlier recurring rate. A quantity or plan change can also explain an increase.");
    for(const v of r.hikes)item(hikes,v.merchant+" · "+m(v.oldAmount)+" → "+m(v.newAmount),"+"+m(v.change)+" per charge · "+v.percent+" increase · "+m(v.extraAnnual)+" extra per year");
    if(!r.hikes.length)hikes.append(tag("p","No current recurring rate increase detected."));
    const dup=panel("Possible duplicates","Same merchant and amount on the same day or within three days. Check receipts for separate purchases.");
    dup.id="duplicate-results";bills.id="renewal-checklist";
    let shown=0;
    const more=btn("more-duplicates","Show more duplicate pairs",()=>appendPairs(true));
    const note=tag("p");note.setAttribute("role","status");
    function appendPairs(moveFocus){
      const end=Math.min(shown+40,r.duplicates.length);
      let first;
      for(;shown<end;shown++){
        const v=r.duplicates[shown],el=item(dup,v.merchant+" · "+m(v.amount),v.dates.join(" / "));
        rawRows(el,v.rows);first??=el;
      }
      if(r.duplicates.length>40){
        note.textContent="Showing "+shown+" of "+r.duplicates.length+" possible duplicate pairs.";
        dup.append(note);
        if(shown<r.duplicates.length)dup.append(more);else more.remove();
      }
      if(moveFocus)first?.querySelector("summary")?.focus();
    }
    appendPairs(false);
    if(!r.duplicates.length)dup.append(tag("p","No matching charge pairs in the date window."));
    if(r.annualCandidates.length){const el=panel("Annual renewals to confirm","A single annual-looking charge stays outside projected spend until the cadence is confirmed.");r.annualCandidates.forEach(v=>item(el,v.merchant+" · "+m(v.amount),v.date+" · "+v.raw));}
    if(r.categories.length){const cats=panel("Annualized spend by category");r.categories.forEach(v=>item(cats,v.name,m(v.annual)+" / year"));}
    if(r.observedSpend.length){const top=panel("Top merchants by observed spending","Statement debits, including one-off purchases, ranked by total amount.");r.observedSpend.slice(0,5).forEach(v=>item(top,v.name,m(v.amount)));}
    if(r.skipped.length||r.credits){const exc=panel("Excluded transactions",r.credits+" credit entries and "+r.skipped.length+" rows excluded from the expense analysis.");for(const v of r.skipped.slice(0,50))item(exc,"Row "+v.line,v.reason);if(r.skipped.length>50)exc.append(tag("p","Showing the first 50 exclusions."));}
    const share=panel("Share your summary","The card starts with totals and counts only. The checklist includes merchant names.");share.classList.add("share");
    const canvas=tag("canvas");canvas.id="card";canvas.setAttribute("aria-label","Subscription audit share card");
    const box=tag("input");box.type="checkbox";box.id="names";const lbl=tag("label");lbl.append(box,document.createTextNode(" Include top merchant names on the PNG"));
    const include=tag("input");include.type="checkbox";include.id="share-savings";
    const savingsLabel=tag("label");savingsLabel.append(include,document.createTextNode(" Include potential annual savings on the PNG"));
    const paint=()=>draw(canvas,cardStats(report,box.checked,include.checked?scenario(report,selected).annual:null));
    box.addEventListener("change",paint);include.addEventListener("change",paint);paint();
    const bar=tag("div",undefined,"actions");
    bar.append(btn("download-png","Download PNG",()=>{const current=report;canvas.toBlob(b=>{if(b&&report===current)download(b,"subcreep-summary.png");},"image/png");},"primary"),
      btn("download-csv","Download cancel checklist CSV",()=>download(new Blob([checklist(report,selected)],{type:"text/csv;charset=utf-8"}),"subcreep-cancel-checklist.csv")),
      btn("print","Print / Save checklist as PDF",()=>{refreshPrint();window.print();}));
    share.append(canvas,lbl,savingsLabel,bar);
  }
  function run(scroll){
    discardReport();
    try{
      report=SubEngine.analyze(parsed,mapping,{includeRows:mode==="expense"});
      if(mode==="expense")expenseView=SubExpenseUI(report,$("results"),download);
      else summaries();
      notify(!report.expenses?"No usable expenses. Review the selected columns, purchase signs and excluded rows.":source+" · Audit complete on this device.");
      if(scroll)jump($(mode==="duplicates"?"duplicate-results":mode==="checklist"?"renewal-checklist":"results"));
    }catch(e){discardReport();notify(e.message);}
  }
  document.querySelectorAll(".try").forEach(b=>b.addEventListener("click",sample));
  $("file").addEventListener("change",e=>accept(e.target.files[0]));$("clear").addEventListener("click",()=>{clearAll();$("file").focus();});
  for(const event of ["dragenter","dragover","dragleave","drop"]) $("drop").addEventListener(event,e=>{e.preventDefault();$("drop").classList.toggle("over",event==="dragenter"||event==="dragover");if(event==="drop")accept(e.dataTransfer.files[0]);});
  window.addEventListener("pagehide",()=>clearAll(""));
  if($("trend")){
    const demo=SubEngine.parseCSV(SubSample.csv),r=SubEngine.analyze(demo,SubEngine.suggest(demo.headers,"Chase"));
    $("snap-total").textContent=money(r.annual);$("snap-count").textContent=r.recurring.length+" merchants";
    const monthly=new Map();
    for(const series of r.recurring.filter(v=>v.cadence==="monthly"))for(const v of series.rows){const k=v.date.slice(0,7);monthly.set(k,(monthly.get(k)||0)+v.amount);}
    const months=[...monthly.keys()].sort(),c=$("trend"),ctx=c.getContext("2d");ctx.clearRect(0,0,c.width,c.height);
    const values=months.map(k=>monthly.get(k)),max=Math.max(...values,1),slot=750/months.length;
    for(let i=0;i<3;i++){ctx.fillStyle="#34534c";ctx.fillRect(4,30+50*i,750,1);}
    months.forEach((k,i)=>{const h=Math.round(123*values[i]/max),x=7+i*slot;ctx.fillStyle=i>=months.length-4?"#cbe9a0":"#789d87";ctx.fillRect(x,146-h,slot*.65,h);
      ctx.fillStyle="#cedbd2";ctx.font="15px Arial";ctx.fillText(["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][Number(k.slice(-2))-1],x,174);});
  }
})();
