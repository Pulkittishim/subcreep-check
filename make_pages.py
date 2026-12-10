"""Build canonical static pages. No customer records or remote frontend assets."""
from pathlib import Path
import base64, json, html, os
from xml.etree import ElementTree as ET
from pricing_samples import pricing_samples
ROOT=Path(__file__).resolve().parent
DIST=ROOT/"dist"
ORIGIN="https://subcreep-check.pulkitmagesh2021.chatgpt.site"
E=lambda x:html.escape(str(x),quote=True)
def a(path,title):return f'<a href="{E(path)}">{E(title)}</a>'
def mast():
    return '<header class="mast"><div class="frame nav"><a href="/" class="brand"><i aria-hidden="true" class="mark"><b></b><b></b><b></b></i>SubCreep<span>Check</span></a><nav aria-label="Primary"><a href="/#analyzer">Analyzer</a><a href="/#guides">Guides</a><a href="/privacy/">Privacy</a></nav></div></header>'
def analyzer(mode=""):
    markup = '''<section id="analyzer" class="analyzer"><div class="section-head"><div><p class="kicker">Statement analyzer</p><h2>Check your statement</h2></div><button type="button" class="clear" id="clear" hidden>Clear Statement Data Now</button></div>
<div class="intake"><div id="drop" class="drop"><span class="file-icon" aria-hidden="true">⇩</span><h3>Drop a statement CSV here</h3><p>Or choose a file saved on this device.</p><label class="pick">Choose CSV<input id="file" type="file" accept=".csv,text/csv"></label><small>One account at a time · Up to 8 MiB</small></div>
<div class="sample-box"><p class="kicker">Sample statement</p><h3>Explore a year of charges.</h3><p>Follow a price hike, inspect repeat payments and see the original rows in a fictional account.</p><button type="button" class="secondary try">Try Sample Statement — No Upload Needed</button></div></div>
<p id="status" role="status"></p><section id="mapping" hidden></section><section id="results" hidden></section></section>'''
    if mode == "expense":
        markup = markup.replace("Check your statement", "Review purchases by year").replace("Explore a year of charges.", "Try the expense review.").replace("Follow a price hike, inspect repeat payments and see the original rows in a fictional account.", "Classify fictional purchases, compare categories and export the working paper.")
    return markup.replace('id="analyzer"', f'id="analyzer" data-mode="{E(mode)}"') if mode else markup
def faqs(items):
    return '<section class="faq"><h2>Common questions</h2>'+''.join('<details><summary>'+E(v['q'])+'</summary><p>'+E(v['a'])+'</p></details>' for v in items)+'</section>'
def schema(items):
    return '<script type="application/ld+json">'+json.dumps({"@context":"https://schema.org","@type":"FAQPage","mainEntity":[{"@type":"Question","name":v["q"],"acceptedAnswer":{"@type":"Answer","text":v["a"]}} for v in items]},ensure_ascii=False).replace("<","\\u003c")+"</script>"
def page(path,title,desc,body,*,app=False,faq=None,bank="",mode=""):
    canonical=ORIGIN+path
    assets = ["/engine.js", "/sample.js", "/exports.js"]
    if mode == "expense": assets += ["/expense.js", "/expense-ui.js"]
    scripts = "".join(f'<script src="{asset}" defer></script>' for asset in [*assets, "/app.js"]) if app else ""
    csp="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'none'; form-action 'none'; object-src 'none'; base-uri 'none'"
    alt="Synthetic bank statement showing how a monthly price increase adds $30 per year."
    doc=f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="{csp}"><title>{E(title)} | SubCreep Check</title><meta name="description" content="{E(desc)}"><link rel="canonical" href="{canonical}"><meta property="og:type" content="website"><meta property="og:site_name" content="SubCreep Check"><meta property="og:image" content="{ORIGIN}/og-card.png"><meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="{alt}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="{E(title)}"><meta name="twitter:description" content="{E(desc)}"><meta name="twitter:image" content="{ORIGIN}/og-card.png"><meta name="twitter:image:alt" content="{alt}"><meta property="og:title" content="{E(title)}"><meta property="og:description" content="{E(desc)}"><meta property="og:url" content="{canonical}"><link rel="stylesheet" href="/style.css"><link rel="icon" type="image/png" href="/icon.png">{schema(faq) if faq else ''}{scripts}</head><body data-bank="{E(bank)}"><a class="skip" href="#main">Skip to content</a>{mast()}<main class="frame" id="main">{body}</main><footer class="frame"><strong>SubCreep Check</strong><div>{a("/privacy/","File privacy")} {a("/pricing/","Business audit")} {a("https://supplier-sheet-check.pulkitmagesh2021.chatgpt.site/","Check supplier costs")}</div></footer><section id="print-sheet"></section></body></html>'''
    dst=DIST/path.strip("/")/"index.html";dst.parent.mkdir(parents=True,exist_ok=True);dst.write_text(doc,encoding="utf-8")
def story(k,title,intro):return f'<div class="story"><p class="kicker">{E(k)}</p><h1>{E(title)}</h1><p class="intro">{E(intro)}</p></div>'
def main():
    guides=json.loads((ROOT/"guides.json").read_text(encoding="utf-8-sig"))
    assert len(guides)==len(set(g["path"] for g in guides))>=9
    titles={g["path"]:g["heading"] for g in guides}|{"/":"Statement analyzer","/privacy/":"File privacy","/pricing/":"Business audit"}
    hero='''<div class="hero"><div class="hero-copy"><p class="kicker"><i class="signal"></i> Private statement audit</p><h1>Find the creep in your <em>subscriptions.</em></h1><p class="intro">See what renews, which prices went up, and where you may have been charged twice. All from a bank or card CSV on your device.</p><div class="actions"><a class="primary" href="#analyzer">Check my statement <span aria-hidden="true">↓</span></a><button class="text-btn try" type="button">Try the sample <span aria-hidden="true">↗</span></button></div><p class="local"><i class="signal"></i> No bank login <span>·</span> No uploads <span>·</span> Free for personal use</p></div><aside class="snapshot" aria-label="Preview of the fictional sample"><div class="snap-top"><span>Annual spend snapshot</span><span class="pill">Sample data</span></div><div id="snap-total" class="snap-value">—</div><p>annualized recurring spend</p><canvas id="trend" width="760" height="190" role="img" aria-label="Monthly recurring charges in the synthetic statement"></canvas><div class="snap-foot"><span><i></i> Monthly recurring charges</span><strong id="snap-count"></strong></div></aside></div>'''
    directory='<section id="guides" class="directory"><p class="kicker">CSV field guides</p><h2>Start with your statement.</h2><div class="guide-list">'+''.join(a(g["path"],g["heading"]) for g in guides)+'</div></section>'
    page("/","Subscription finder and silent price increase detector","Find recurring bank and card charges, price increases and possible duplicates in a local CSV. No bank login or statement upload.",hero+analyzer()+directory,app=True)
    body=story("Privacy","Your statement stays with you.","The financial calculations run in this tab. You can test the workflow with your connection off.")
    body+='''<article class="prose"><h2>Try it offline</h2><ol><li>Open the analyzer and let the page finish loading.</li><li>Disconnect Wi-Fi or choose Offline in your browser’s Network panel. Keep this tab open.</li><li>Load the sample or select a CSV, confirm the columns and run the check. The charts, checklist and PNG still work.</li></ol><h2>What your browser keeps</h2><p>Rows and raw descriptions stay in working memory. The app uses no statement database, cookies, browser storage, analytics, external fonts or AI service. Its file-processing code makes no network calls. Use Clear Statement Data Now to remove the selected file, mappings, findings and generated card from this tab.</p><p>The host serves the public page and can see ordinary connection details. Files you download, print or save as PDFs remain wherever you saved them. Clear those separately if needed.</p><h2>What sharing includes</h2><p>By default, the PNG contains totals and counts. You can add potential savings or up to three merchant names to the PNG. Each is optional. The cancellation checklist includes merchant names so you can act on it. The business inquiry link opens your mail app with a subject only.</p></article>'''
    page("/privacy/","Statement privacy and offline verification","Test local CSV parsing with Wi-Fi off, see what is held in memory and learn what the PNG and checklist contain.",body)
    body=story("Pricing","Free analysis or a managed review.","Use the analyzer on your device, or request a scoped review of multiple accounts by invoice.")
    body += pricing_samples()
    page("/pricing/","Free analyzer, $29 statement cleanup and $99 business audit","Run your personal CSV check for free. Compare a $29 year-end multi-card statement cleanup and a $99 small-business SaaS audit by invoice.",body)
    for g in guides:
        mode = g.get("mode", "")
        body=story("Statement field guide",g["heading"],g["description"])
        if mode == "expense": body += '<p class="expense-disclaimer">Organizational helper only — not tax advice; review with your accountant</p>'
        if "mode" in g: body += analyzer(mode)
        body+='<div class="guide-columns"><article><h2>Step by step</h2><ol>'+''.join("<li>"+E(x)+"</li>" for x in g["steps"])+'</ol></article><aside><p class="kicker">Worked example</p><h2>'+E(g["example"]["title"])+"</h2><p>"+E(g["example"]["body"])+"</p></aside></div>"
        body+=("" if "mode" in g else analyzer())+faqs(g["faq"])+'<section class="refs"><div><h2>Sources</h2>'+''.join(a(s["url"],s["title"]) for s in g["sources"])+'</div><div><h2>Related guides</h2>'+''.join(a(k,titles[k]) for k in g["related"])+'</div></section>'
        page(g["path"],g["title"],g["description"],body,app=True,faq=g["faq"],bank=g.get("bank",""),mode=mode)
    tree=ET.Element("urlset",xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for route in sorted(titles):ET.SubElement(ET.SubElement(tree,"url"),"loc").text=ORIGIN+route
    ET.ElementTree(tree).write(DIST/"sitemap.xml",encoding="utf-8",xml_declaration=True)
    (DIST/"robots.txt").write_text("User-agent: *\nAllow: /\nSitemap: "+ORIGIN+"/sitemap.xml\n",encoding="utf-8")
    print(len(titles),"canonical pages")

if __name__ == "__main__":
    main()
