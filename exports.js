/* Generate share material entirely in browser memory. Only the opt-in names pass to the painter. */
(() => {
  "use strict";
  const money=(cents,code="USD")=>{
    if(!Number.isSafeInteger(cents))throw Error("Invalid cent value");
    const v=BigInt(cents),n=v<0n?-v:v;
    return (v<0n?"−":"")+(code==="USD"?"$":code+" ")+(n/100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g,",")+"."+(n%100n).toString().padStart(2,"0");
  };
  const ranked=r=>[...r.recurring].sort((a,b)=>b.annual-a.annual||a.merchant.localeCompare(b.merchant));
  function scenario(r,selected){
    const rows=ranked(r).filter(row=>selected.has(row));
    let annual=0;
    for(const row of rows){
      if(!Number.isSafeInteger(row.annual)||row.annual<0||!Number.isSafeInteger(annual+row.annual))throw Error("Savings exceed the supported range.");
      annual+=row.annual;
    }
    return {rows,annual};
  }
  function cardStats(r,includeNames=false,savings=null){
    const value={annual:money(r.annual,r.currency),count:r.recurring.length,hikes:r.hikes.length,duplicates:r.duplicates.length};
    if(includeNames)value.names=ranked(r).slice(0,3).map(v=>v.merchant);
    if(savings!==null)value.savings=money(savings,r.currency);
    return value;
  }
  function draw(canvas,s){
    canvas.width=1200;canvas.height=630;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#132b2c";ctx.fillRect(0,0,1200,630);
    const put=(str,x,y,size,color,bold=false,max=1070)=>{ctx.font=(bold?"700 ":"500 ")+size+"px Arial";ctx.fillStyle=color;ctx.fillText(str,x,y,max);};
    ctx.strokeStyle="#3d5d58";ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(58,107);ctx.lineTo(1142,107);ctx.stroke();
    put("SubCreep Check",60,74,37,"#ecf2e3",true);
    put("STATEMENT AUDIT",870,70,22,"#c6e79e",true);
    put("Annualized recurring charges",60,182,32,"#d8e3d4");
    put(s.annual,54,321,134,"#cef2a3",true);
    const entries=[[s.count,"recurring merchants"],[s.hikes,"price increases"],[s.duplicates,"possible duplicates"]];
    entries.forEach(([v,k],i)=>{const x=62+i*370;put(String(v),x,433,64,"#fff",true);put(k,x,478,27,"#d9e4d4");});
    ctx.beginPath();ctx.moveTo(58,515);ctx.lineTo(1142,515);ctx.stroke();
    if(s.savings)put("Potential annual savings · "+s.savings,62,554,28,"#cef2a3",true);
    put(s.names?.length?"Top recurring merchants · "+s.names.join(" / "):"Private by default · No bank login · Audited on this device",62,s.savings?600:575,26,"#cbd7cd");
  }
  function formulaSafe(s){
    s=String(s??"");
    if(/^[\s\uFEFF]*[=+@\-\uFF1D\uFF0B\uFF0D\uFF20]/u.test(s)||/^[\t\r\n]/u.test(s))s="'"+s;
    return '"'+s.replaceAll('"','""')+'"';
  }
  function checklist(r,selected=new Set()){
    const rows=[["Merchant","Cadence","Latest charge","Annualized cost","Currency","Action"]];
    const plan=scenario(r,selected);
    for(const m of plan.rows.length?plan.rows:ranked(r))rows.push([m.merchant,m.cadence,money(m.amount,r.currency),money(m.annual,r.currency),r.currency,plan.rows.length?"Selected for potential cancellation":"Review renewal and cancellation terms"]);
    if(plan.rows.length)rows.push(["Potential annual savings","","",money(plan.annual,r.currency),r.currency,"Estimate at the current rate"]);
    return "\uFEFF"+rows.map(row=>row.map(formulaSafe).join(",")).join("\r\n")+"\r\n";
  }
  const api={money,ranked,scenario,cardStats,draw,checklist,formulaSafe};globalThis.SubExport=api;
  if(typeof module!=="undefined")module.exports=api;
})();
