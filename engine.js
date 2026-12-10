/* Local-only statement analysis. Amounts use integer minor units in a single currency. */
(function () {
  "use strict";
  const DAY = 86_400_000;
  const MAX_ROWS = 30_000;
  // These supported currencies each have exactly two minor-unit decimal places.
  const currencies = new Set("USD CAD EUR GBP AUD NZD SGD HKD CHF MXN SEK NOK DKK PLN ZAR BRL".split(" "));
  const currencySymbols = {"$":"dollar","€":"EUR","£":"GBP"};
  const dollarCurrencies = new Set(["USD","CAD","AUD","NZD","SGD","HKD","MXN"]);
  const frequency = {monthly:12,quarterly:4,annual:1};
  const range = {monthly:[26,35],quarterly:[80,100],annual:[350,380]};
  const grace = {monthly:45,quarterly:120,annual:420};
  function exact(n) {
    if (!Number.isSafeInteger(n)) throw Error("The amount or combined total is too large to represent safely.");
    return n;
  }
  function norm(s) {return String(s ?? "").normalize("NFKC").trim().toLowerCase().replace(/[^a-z0-9]+/g," ").trim();}
  function moneyCents(value, currency="USD") {
    let text=String(value ?? "").trim();
    if (!text) throw Error("Missing amount.");
    if (!currencies.has(currency)) throw Error("Choose a supported two-decimal currency.");
    const parenthesized=/^\(.*\)$/.test(text);
    let negative=parenthesized, explicitSign=false;
    if (parenthesized) text=text.slice(1,-1).trim();
    if (/^[+-]/.test(text)) {
      if (parenthesized) throw Error("Conflicting signs.");
      negative=text[0]==="-";explicitSign=true;text=text.slice(1).trim();
    }
    if (currencySymbols[text[0]]) {
      const symbol=currencySymbols[text[0]];
      if (symbol==="dollar" ? !dollarCurrencies.has(currency) : symbol!==currency) throw Error("Currency symbol mismatch.");
      text=text.slice(1).trim();
      if (/^[+-]/.test(text)){
        if (parenthesized||explicitSign) throw Error("Conflicting signs.");
        negative=text[0]==="-";text=text.slice(1).trim();
      }
    }
    if (!/^(?:\d{1,12}|\d{1,3}(?:,\d{3}){1,3})(?:\.\d{1,2})?$/.test(text))
      throw Error("Amount must use a decimal point and at most two decimal places.");
    const [whole,frac=""]=text.replaceAll(",","").split(".");
    const result=BigInt(whole)*100n+BigInt(frac.padEnd(2,"0"));
    return exact(Number(negative?-result:result));
  }
  function parseDate(value,order="mdy") {
    const str=String(value ?? "").trim();
    let y,m,d;
    let hit=/^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(str) || /^(\d{4})(\d{2})(\d{2})$/.exec(str);
    if (hit) [,y,m,d]=hit;
    else {
      hit=/^(\d{1,2})([/.-])(\d{1,2})\2(\d{4}|\d{2})$/.exec(str);
      if (!hit || !["mdy","dmy"].includes(order)) throw Error("Date format is unrecognized.");
      y=hit[4];m=order==="mdy"?hit[1]:hit[3];d=order==="mdy"?hit[3]:hit[1];
      if (y.length===2) y=Number(y)+(Number(y)>=70?1900:2000);
    }
    y=Number(y);m=Number(m);d=Number(d);
    if(y<1900 || y>2199) throw Error("Date year is out of range.");
    const utc=new Date(Date.UTC(y,m-1,d));
    if(utc.getUTCFullYear()!==y || utc.getUTCMonth()!==m-1 || utc.getUTCDate()!==d) throw Error("Invalid calendar date.");
    return {date:utc.toISOString().slice(0,10),day:Math.floor(utc.getTime()/DAY)};
  }
  function tokenize(text,delim,firstLine=1) {
    const result=[];let cells=[],field="",quoted=false,closed=false,line=firstLine,start=firstLine,total=0;
    function cell(){
      if(cells.length>=180 || ++total>900_000) throw Error("Statement has too many columns or cells.");
      cells.push(field);field="";closed=false;
    }
    function finish(){
      cell();if(cells.some(x=>x.trim()))result.push({line:start,cells});cells=[];
      if(result.length>MAX_ROWS+20) throw Error("Split files with more than 30,000 rows.");
    }
    for(let i=0;i<text.length;i++){
      const ch=text[i], eol=ch==="\r"||ch==="\n", crlf=ch==="\r"&&text[i+1]==="\n";
      if(quoted){
        if(ch==='"'){
          if(text[i+1]==='"'){i++;field+='"';}else{quoted=false;closed=true;}
        }else{field+=ch;if(eol){if(crlf){i++;field+="\n";}line++;}}
      } else if(ch===delim) cell();
      else if(eol){finish();if(crlf)i++;line++;start=line;}
      else if(closed){if(ch!==" "&&ch!=="\t")throw Error("Unexpected text after a quoted CSV cell.");}
      else if(ch==='"'){if(field)throw Error("Invalid CSV quoting.");quoted=true;}
      else field+=ch;
    }
    if(quoted)throw Error("The CSV ends inside a quoted cell.");
    if(cells.length||field||closed)finish();
    return result;
  }
  const dateLabels=["transaction date","date","trans date","posted date","posting date","post date","clearing date","datetime","run date"];
  function looksDate(value){
    return /^(?:\d{4}-\d{1,2}-\d{1,2}|\d{8}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})$/.test(String(value??"").trim());
  }
  function statementHeader(cells) {
    const names=cells.map(norm);
    return names.some(name=>dateLabels.includes(name)) &&
      names.some(name=>/^(description|merchant|payee|name|gross|debit|debits|amount|amount total|transaction description|withdrawals)$/.test(name));
  }
  function pickDelimiter(text){
    const choices=[",",";","\t"], sample=text.slice(0,12000);
    const widths=choices.map(()=>new Map());
    const datedRows=[0,0,0];
    let start=0,quoted=false,counts=[0,0,0],records=0;
    function consider(end){
      const record=sample.slice(start,end);
      if(!record.trim())return null;
      records++;
      for(let k=0;k<choices.length;k++){
        if(!counts[k])continue;
        const first=record.slice(0,record.indexOf(choices[k])).trim().replace(/^"(.*)"$/,"$1");
        if(looksDate(first))datedRows[k]++;
        if(/date/i.test(record)){
          try{
            const [row]=tokenize(record,choices[k]);
            if(row&&statementHeader(row.cells))return choices[k];
          }catch{ /* A quote can belong to a different delimiter. */ }
        }
        widths[k].set(counts[k],(widths[k].get(counts[k])||0)+1);
      }
      return null;
    }
    for(let i=0;i<sample.length;i++){
      const c=sample[i];
      if(c==='"'){if(quoted&&sample[i+1]==='"')i++;else quoted=!quoted;continue;}
      if(quoted)continue;
      if(c==="\n"||c==="\r"){
        const found=consider(i);
        if(found)return found;
        if(c==="\r"&&sample[i+1]==="\n")i++;
        start=i+1;counts=[0,0,0];
        if(records>=32)break;
      }else{
        const k=choices.indexOf(c);
        if(k>=0)counts[k]++;
      }
    }
    if(!quoted&&records<32&&sample.length===text.length){
      const found=consider(sample.length);
      if(found)return found;
    }
    // Stable column counts across records are stronger evidence than punctuation in one memo.
    const dates=Math.max(...datedRows);
    if(dates>0 && (dates>=2||records===1) && datedRows.filter(n=>n===dates).length===1)return choices[datedRows.indexOf(dates)];
    const support=widths.map(histogram=>Math.max(0,...histogram.values()));
    return choices[support.indexOf(Math.max(...support))];
  }
  function decodeCSV(input){
    if(!(input instanceof ArrayBuffer)&&!(input instanceof Uint8Array))throw Error("Choose a CSV file.");
    const bytes=input instanceof Uint8Array?input:new Uint8Array(input);
    if(bytes.length>8*1024*1024)throw Error("Choose a CSV up to 8 MiB.");
    const encoding=bytes[0]===0xff&&bytes[1]===0xfe?"utf-16le":bytes[0]===0xfe&&bytes[1]===0xff?"utf-16be":"utf-8";
    try{return new TextDecoder(encoding,{fatal:true}).decode(bytes);}
    catch{throw Error("Save the CSV as UTF-8 or UTF-16 with a byte-order mark.");}
  }
  function parseCSV(text){
    if(typeof text!=="string" || text.length>8*1024*1024 || text.includes("\0"))throw Error("Choose a UTF-8 or BOM-marked UTF-16 CSV up to 8 MiB.");
    text=text.replace(/^\uFEFF/,"");
    const declaration=/^sep=([,;\t])(?:\r\n|\r|\n)/i.exec(text);
    const records=declaration
      ? tokenize(text.slice(declaration[0].length),declaration[1],2)
      : tokenize(text,pickDelimiter(text));
    if(!records.length)throw Error("Empty statement.");
    let headers,rows,headerless=false;
    if(looksDate(records[0].cells[0])){
      const width=records[0].cells.length;
      if(width===5 && /^[+-]?[\d,.]+$/.test(records[0].cells[1].trim()))
        headers=["Date","Amount","Account marker","Check number","Description"];
      else headers=Array.from({length:width},(_,i)=>"Column "+(i+1));
      rows=records;headerless=true;
    }else{
      const headerIndex=records.slice(0,20).findIndex(row=>statementHeader(row.cells));
      const index=headerIndex<0?0:headerIndex;
      headers=records[index].cells.map(c=>c.trim());rows=records.slice(index+1);
    }
    if(headers.length<2 || !rows.length)throw Error("Include transaction rows and at least two columns.");
    if(rows.length>MAX_ROWS)throw Error("Split files with more than 30,000 rows.");
    return {headers,rows,headerless};
  }
  const bankNames=Object.freeze(["Chase","American Express","Capital One","Bank of America","Citibank","Wells Fargo","Apple Card","PayPal","Discover","U.S. Bank","PNC","Navy Federal","USAA","SoFi","Ally Bank","Fidelity","Charles Schwab","Venmo","Cash App"]);
  function detectBank(h, hint) {
    const key=norm(hint);
    const known=bankNames.find(bank=>norm(bank)===key);
    if(known)return known;
    if(key==="amex")return "American Express";
    if(key==="citi")return "Citibank";
    const has=k=>h.includes(k);
    if(has("clearing date")&&has("purchased by")) return "Apple Card";
    if(has("gross")&&has("net")&&(has("time zone")||has("balance impact")))return "PayPal";
    if(has("card member")||has("appears on your statement as"))return "American Express";
    if((has("card no")||has("card number"))&&has("debit")&&has("credit"))return "Capital One";
    if(has("debit")&&has("credit")&&(has("member name")||has("status")&&has("date")&&has("description")))return "Citibank";
    if(has("post date")&&has("type")&&has("memo") || has("details") && has("posting date") && has("balance"))return "Chase";
    if(has("running bal") || has("reference number")&&has("payee")&&has("address"))return "Bank of America";
    if(has("account marker")&&has("check number"))return "Wells Fargo";
    if(has("trans date")&&has("post date")&&has("category")&&has("amount"))return "Discover";
    if(has("transaction")&&has("name")&&has("memo")&&has("amount"))return "U.S. Bank";
    if(has("credit debit indicator")&&has("type group"))return "Navy Federal";
    if(has("original description")&&has("category")&&has("status"))return "USAA";
    if(has("current balance")&&has("amount")&&has("type")&&has("status"))return "SoFi";
    if(has("time")&&has("type")&&has("description")&&has("amount"))return "Ally Bank";
    if(has("run date")&&has("action")&&has("symbol"))return "Fidelity";
    if(has("action")&&has("symbol")&&has("fees comm"))return "Charles Schwab";
    if(has("datetime")&&has("to")&&has("from")&&has("amount total"))return "Venmo";
    if(has("transaction id")&&has("net amount")&&has("name of sender receiver"))return "Cash App";
    return "Custom";
  }
  function suggest(headers,hint=""){
    const h=headers.map(norm), bank=detectBank(h,hint);
    const col=(...names)=>{
      for(const n of names){
        const first=h.indexOf(n);
        if(first!==-1)return h.lastIndexOf(n)===first?first:-1;
      }return -1;
    };
    const debit=col("debit","debits","withdrawals","withdrawal","debit amount","money out","charges");
    const credit=col("credit","credits","deposits","deposit","credit amount","money in");
    const type=col("credit debit indicator","debit credit","debit credit indicator","transaction type","action","type","details","balance impact");
    const amount=bank==="PayPal"?col("net","gross","amount"):bank==="Cash App"?col("net amount"):bank==="Venmo"?col("amount total"):col("amount","amount usd","transaction amount","amount us dollars","transaction amount usd","gross","net");
    let sign="choose";
    if(debit!==-1&&credit!==-1)sign="split";
    else if(["American Express","Apple Card","Discover"].includes(bank))sign="positive";
    else if(["Chase","PayPal","Wells Fargo","U.S. Bank","SoFi","USAA","Ally Bank","Fidelity","Charles Schwab","Venmo","Cash App"].includes(bank)||bank==="Bank of America"&&h.includes("running bal"))sign="negative";
    else if(type!==-1)sign="type";
    const merchant=bank==="Venmo"?col("to"):bank==="Cash App"?col("name of sender receiver"):col("merchant","merchant name","payee","name","description","transaction description","original description","memo");
    return {bank,date:col(...dateLabels),merchant,
      amount,debit,credit,type,currency:col("currency","currency code"),category:col("category","merchant category"),sign,dateOrder:"mdy",currencyCode:""};
  }
  function normalizeMerchant(raw) {
    let s=String(raw??"").normalize("NFKC").toUpperCase().trim();
    s=s.replace(/^(?:(?:POS(?:\s+(?:DEBIT|PURCHASE))?|DEBIT CARD(?: PURCHASE)?|CHECKCARD(?: PURCHASE)?|CREDIT CARD PURCHASE|RECURRING(?: (?:PAYMENT|PURCHASE|DEBIT))?|PURCHASE AUTHORIZED ON|PURCHASE)\b[\s*:.-]*)+/,"")
      .replace(/\b(?:CARD(?: ENDING(?: IN)?| NO| NUMBER)?|ACCT|ACCOUNT|VISA|MASTERCARD)\s*[:#*-]?\s*(?:[X*\d -]{0,24})\d{4}\b/g," ")
      .replace(/(?:\bX{2,}|\*{2,})[- ]?\d{4}\b/g," ")
      .replace(/\b(?:\d[ -]?){13,19}\b/g," ")
      .replace(/\b(?:19|20)\d{2}[-/]\d{1,2}[-/]\d{1,2}\b|\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b/g," ")
      .replace(/\b(?:STORE|LOCATION|LOC|TERMINAL|REFERENCE|REF|AUTH)\s*(?:NO\.?|NUMBER|ID)?\s*[:#-]?\s*\d{2,}\b/g," ")
      .replace(/(?:^|\s)#\s*\d{2,}\b/g," ")
      .replace(/\b(?:RECURRING(?: PAYMENT| DEBIT)?|MONTHLY SUBSCRIPTION|ANNUAL (?:RENEWAL|SUBSCRIPTION|MEMBERSHIP)|AUTOPAY)\b/g," ")
      .replace(/[^\p{L}\p{N}]+/gu," ").replace(/\s+/g," ").trim();
    if(/^(?:AMZN MKTP|AMAZON MARKETPLACE|AMAZON MKTPL)\b/.test(s))return "AMAZON MARKETPLACE";
    return s;
  }
  function pct(n,d){
    if(!d)return null;
    const scaled=(BigInt(n)*10000n*2n+BigInt(d))/(2n*BigInt(d));
    return (scaled/100n)+"."+(scaled%100n).toString().padStart(2,"0")+"%";
  }
  const creditTypes=new Set(["credit","cr","c","refund","return","payment","payment thank you","payment received","payment made","reversal","deposit","credit adjustment","cashback","cash back"]);
  const debitTypes=new Set(["debit","dr","d","charge","sale","purchase","card purchase","purchase transaction","recurring","withdrawal"]);
  function eligibleActivity(bank,type){
    if(bank==="Fidelity"||bank==="Charles Schwab")return /^(?:card purchase|debit card purchase|visa purchase|visa debit|checkcard purchase|check card purchase)(?: |$)/.test(type);
    if(bank==="Venmo")return /^(?:payment|merchant payment|charge|purchase|venmo card transaction|venmo debit card purchase|venmo card purchase|merchant transaction)$/.test(type);
    if(bank==="Cash App")return /^(?:p2p|payment|card transaction|cash card|cash app card|card purchase|purchase|cash card purchase|cash app card purchase|commerce)$/.test(type);
    if(bank==="SoFi"||bank==="Ally Bank")return !/\b(?:transfer|vault|interest|deposit)\b/.test(type);
    return true;
  }
  function inspect(parsed,mapping){
    if(!mapping||!parsed||!Array.isArray(parsed.headers)||!Array.isArray(parsed.rows))throw Error("Open a statement and confirm its columns.");
    const {sign}=mapping;
    if(!["negative","positive","split","type"].includes(sign))throw Error("Choose how your statement represents spending.");
    if(!["mdy","dmy"].includes(mapping.dateOrder))throw Error("Confirm the date order.");
    const required=["date","merchant",...(sign==="split"?["debit","credit"]:sign==="type"?["amount","type"]:["amount"])];
    const indices=required.map(k=>mapping[k]);
    if(indices.some(i=>!Number.isInteger(i)||i<0||i>=parsed.headers.length)||new Set(indices).size!==indices.length)
      throw Error("Choose a distinct column for each required field.");
    const at=(row,key)=>row.cells[mapping[key]]??"";
    const normalizedHeaders=parsed.headers.map(norm);
    const brokerage=mapping.bank==="Fidelity"||mapping.bank==="Charles Schwab";
    const symbolCol=normalizedHeaders.indexOf("symbol");
    if(brokerage){
      for(const label of ["account","account number","account name"]){
        const index=normalizedHeaders.indexOf(label);
        if(index<0)continue;
        const accounts=new Set(parsed.rows.map(r=>(r.cells[index]??"").trim()).filter(Boolean));
        if(accounts.size>1)throw Error("Export one brokerage account at a time before comparing charges.");
      }
    }
    const statusCol=normalizedHeaders.indexOf("status");
    const balanceImpactCol=mapping.bank==="PayPal"?normalizedHeaders.indexOf("balance impact"):-1;
    const originalCol=normalizedHeaders.indexOf("original description");
    const rawCol=originalCol!==-1?originalCol:normalizedHeaders.findIndex(name=>["description","transaction description"].includes(name));
    const codeCol=mapping.currency;
    const codes=new Set();
    if(codeCol>=0)for(const row of parsed.rows){const code=String(at(row,"currency")).trim().toUpperCase();if(code)codes.add(code);}
    const pick=String(mapping.currencyCode||"").trim().toUpperCase();
    if(!pick&&codes.size>1)throw Error("The statement contains multiple currencies. Select a single currency before comparing charges.");
    const curr=pick||[...codes][0]||"USD";
    if(!currencies.has(curr))throw Error("Choose a supported two-decimal currency.");
    let credits=0,last=null;
    const skipped=[],expenses=[];
    for(const row of parsed.rows){
      try{
        if(row.cells.length>parsed.headers.length&&row.cells.slice(parsed.headers.length).some(v=>v.trim())) throw Error("Extra cells beyond the header.");
        if(codeCol>=0&&at(row,"currency").trim().toUpperCase()!==curr) throw Error("Missing or different currency.");
        if(statusCol>=0 && /^(?:pending|scheduled|declined|voided|failed|denied|cancelled|canceled|reversed|expired|processing)$/i.test(row.cells[statusCol]?.trim()||""))throw Error("Transaction is not settled.");
        const type=norm(at(row,"type"));
        let dateField=at(row,"date").trim();
        if(mapping.bank==="Venmo"||mapping.bank==="Cash App"){
          dateField=dateField.replace(/[T ](?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:\s*(?:AM|PM|Z|[A-Z]{2,5}|[+-]\d\d:?\d\d))?$/i,"");
        }
        const {date,day}=parseDate(dateField,mapping.dateOrder);
        const desc=at(row,"merchant"),merchant=normalizeMerchant(desc);
        if(mapping.bank==="PayPal"&&(/\b(?:bank deposit|bank transfer|transfer to bank|add funds|currency conversion|authorization|hold|withdrawal|card deposit|funding)\b/.test(type)))throw Error("Transfer, hold or funding entry.");
        let amount;
        if(sign==="split"){
          const debit=at(row,"debit").trim(), credit=at(row,"credit").trim();
          if(!debit&&!credit)throw Error("Debit and credit are blank.");
          const d=debit?moneyCents(debit,curr):0,rawCredit=credit?moneyCents(credit,curr):0;
          const c=mapping.bank==="Citibank"?Math.abs(rawCredit):rawCredit;
          if(d<0||c<0||d&&c)throw Error("Conflicting debit and credit fields.");
          amount=d-c;
        }else{
          const n=moneyCents(at(row,"amount"),curr);
          if(sign==="type"){
            if(!debitTypes.has(type)&&!creditTypes.has(type))throw Error("Unknown debit/credit type.");
            amount=(creditTypes.has(type)?-1:1)*Math.abs(n);
          }else amount=(sign==="negative"?-1:1)*n;
        }
        if(!last||day>last.day)last={date,day};
        if(balanceImpactCol>=0&&norm(row.cells[balanceImpactCol])==="memo")
          throw Error("PayPal memo entry has no balance impact.");
        const symbol=brokerage&&symbolCol>=0?(row.cells[symbolCol]??"").trim():"";
        if((symbol&&!/^(?:-+|n\/a)$/i.test(symbol))||!eligibleActivity(mapping.bank,type))
          throw Error("Outside the selected account's payment or purchase activity.");
        if(amount<=0){if(amount<0)credits++;continue;}
        if(!merchant||!desc.trim())throw Error("Missing merchant identity.");
        const raw=rawCol>=0 && row.cells[rawCol]?.trim() ? row.cells[rawCol] : desc;
        expenses.push({date,day,raw,amount,merchant,category:at(row,"category").trim()||"Uncategorized",line:row.line});
      }catch(error){skipped.push({line:row.line,reason:error.message});}
    }
    return {expenses,skipped,credits,currency:curr,asof:last};
  }
  function cadence(entries,asof){
    for(const name of ["monthly","quarterly","annual"]){
      const [min,max]=range[name];let start=entries.length-1;
      while(start>0){
        const gap=entries[start].day-entries[start-1].day;
        if(gap<min||gap>max)break;
        start--;
      }
      const series=entries.slice(start);
      const labelled=series.some(r=>/\b(?:recurring|subscription|autopay|monthly membership|annual renewal)\b/i.test(r.raw));
      if(series.length<(name==="annual"||labelled?2:3)||asof-series.at(-1).day>grace[name])continue;
      const repeatedPrice=series.some((r,i)=>i>0&&r.amount===series[i-1].amount);
      if(!repeatedPrice&&!labelled)continue;
      return {name,series};
    }
    return null;
  }
  function analyze(parsed,mapping,{includeRows=false}={}){
    const {expenses,skipped,credits,currency,asof}=inspect(parsed,mapping);
    const groups=new Map(), recurring=[],hikes=[],duplicates=[],annualCandidates=[],byCategory=new Map(),bySpend=new Map();
    for(const r of expenses){
      bySpend.set(r.merchant,exact((bySpend.get(r.merchant)||0)+r.amount));
      // A generic processor or marketplace charge can represent unrelated merchants.
      if(/^(?:PAYPAL )?APPLE COM BILL(?: |$)/.test(r.merchant)
        ||/^(?:AMAZON MARKETPLACE|SQ|SQUARE|SQ GOSQ COM|SQUARE GOSQ COM)$/.test(r.merchant)
        ||/^PAYPAL(?: INST XFER| (?:1 ?)?\d{3} ?\d{3} ?\d{4})?$/.test(r.merchant))continue;
      if(!groups.has(r.merchant))groups.set(r.merchant,[]);
      groups.get(r.merchant).push(r);
    }
    let annual=0;
    for(const [merchant,entries] of groups){
      entries.sort((a,b)=>a.day-b.day||a.line-b.line);
      const distinct=[],lastSeen=new Map();
      for(const r of entries){
        const prior=lastSeen.get(r.amount);
        if(prior&&r.day-prior.day<=3)duplicates.push({merchant,amount:r.amount,dates:[prior.date,r.date],rows:[prior,r]});
        else distinct.push(r);
        // Compare to the start of the cluster so a weekly series of small purchases is not swallowed.
        if(!prior||r.day-prior.day>3)lastSeen.set(r.amount,r);
      }
      const match=cadence(distinct,asof.day);
      if(!match){
        for(const r of distinct)if(/\bannual (?:renewal|membership|subscription)|yearly (?:renewal|subscription)\b/i.test(r.raw))
          annualCandidates.push({merchant,amount:r.amount,date:r.date,raw:r.raw});
        continue;
      }
      const {name,series}=match,latest=series.at(-1),factor=frequency[name];
      const projected=exact(latest.amount*factor);
      annual=exact(annual+projected);byCategory.set(latest.category,exact((byCategory.get(latest.category)||0)+projected));
      recurring.push({merchant,cadence:name,amount:latest.amount,annual:projected,category:latest.category,rows:series});
      let before=series.length-2;
      while(before>=0 && series[before].amount===latest.amount)before--;
      if(before>=0&&series[before].amount<latest.amount){
        const old=series[before].amount,delta=latest.amount-old;
        hikes.push({merchant,cadence:name,oldAmount:old,newAmount:latest.amount,percent:pct(delta,old),extraAnnual:exact(delta*factor),change:delta,date:series[before+1].date});
      }
    }
    recurring.sort((a,b)=>b.annual-a.annual||a.merchant.localeCompare(b.merchant));
    hikes.sort((a,b)=>b.extraAnnual-a.extraAnnual||a.merchant.localeCompare(b.merchant));
    duplicates.sort((a,b)=>b.amount-a.amount||a.dates[1].localeCompare(b.dates[1]));
    const categories=[...byCategory].map(([name,annual])=>({name,annual})).sort((a,b)=>b.annual-a.annual||a.name.localeCompare(b.name));
    return {annual,recurring,hikes,duplicates,annualCandidates,categories,top:recurring.map(r=>({name:r.merchant,annual:r.annual})),
      observedSpend:[...bySpend].map(([name,amount])=>({name,amount})).sort((a,b)=>b.amount-a.amount),
      ...(includeRows?{rows:expenses}:{}),skipped,credits,expenses:expenses.length,currency,through:asof?.date??"",lastDate:asof?.date??""};
  }
  const api={bankNames,decodeCSV,parseCSV,suggest,analyze,normalizeMerchant,moneyCents,parseDate};
  if(typeof module!=="undefined"&&module.exports)module.exports=api;
  if(typeof globalThis!=="undefined")globalThis.SubEngine=api;
})();
