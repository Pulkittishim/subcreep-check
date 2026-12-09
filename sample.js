/* Fictional USD card statement spanning 1 December 2025 through 30 November 2026. */
(function () {
  "use strict";
  const entries=[];
  const iso=(year,month,day)=>year+"-"+String(month).padStart(2,"0")+"-"+String(day).padStart(2,"0");
  const monthly=[
    ["Cinema Harbor","Streaming",3,1549,1799,6],
    ["Cloud Shelf","Cloud storage",5,1999,2999,8],
    ["Juniper Gym","Fitness",8,4400,4900,7],
    ["Design Finch","Software",12,1200,1200,12],
    ["Inbox Desk","Software",14,1800,1800,12],
    ["Maple Audio","Streaming",18,1099,1099,12],
    ["Papertrail Backup","Cloud storage",23,700,700,12]
  ];
  const money=c=>Math.floor(c/100)+"."+String(c%100).padStart(2,"0");
  function charge(date,name,cat,c){entries.push([date,date,name,cat,"Sale","-"+money(c),""]);}
  for(let i=0;i<12;i++){
    const year=i===0?2025:2026,month=i===0?12:i;
    for(const [name,cat,day,old,latest,firstNew] of monthly)
      charge(iso(year,month,day),"RECURRING "+name+" CARD ENDING 8242",cat,i>=firstNew?latest:old);
    if(i%3===1)charge(iso(year,month,10),"Form Folio","Software",3900);
    charge(iso(year,month,1+i%6),"POS DEBIT Orchard Grocery STORE #0381","Groceries",3241+(i*191)%2414);
    charge(iso(year,month,16+i%4),"POS DEBIT Ridge Fuel #1481","Gas",3020+(i*103)%853);
    charge(iso(year,month,24+i%4),"POS DEBIT Finch Street Coffee","Dining",415+(i*21)%299);
  }
  charge("2025-12-01","Trail Locker Annual Renewal","Membership",11900);
  charge("2026-11-30","Trail Locker Annual Renewal","Membership",11900);
  charge("2026-10-04","RECURRING Cinema Harbor CARD ENDING 8242","Streaming",1799);
  entries.push(["2026-06-27","2026-06-27","Orchard Grocery","Groceries","Return","12.48",""]);
  entries.sort((a,b)=>a[0].localeCompare(b[0]));
  const headers=["Transaction Date","Post Date","Description","Category","Type","Amount","Memo"];
  const csv=[headers,...entries].map(row=>row.join(",")).join("\r\n");
  const api={csv};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(typeof globalThis!=="undefined")globalThis.SubSample=api;
})();
