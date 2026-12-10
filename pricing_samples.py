"""Public samples use fictional figures; scope requests collect no statement data."""
from html import escape
from urllib.parse import quote, urlencode


def scope_link(price, name):
    message = (
        f"I would like a scope and Net-7 invoice for the ${price} {name}.\n\n"
        "Number of accounts:\nDate range:\nFile types (CSV/PDF):\nQuestion or priority:\n\n"
        "Please confirm the scope and redaction instructions before I share any files."
    )
    query = urlencode({"subject": f"SubCreep Check — ${price} {name} scope request", "body": message}, quote_via=quote)
    return escape("mailto:pulkitmagesh2021@gmail.com?" + query, quote=True)


def pricing_samples():
    return f'''<nav class="plan-menu" aria-label="Compare options"><a href="#personal">Free analyzer</a><a href="#cleanup">$29 cleanup</a><a href="#business">$99 business audit</a></nav>
<div class="plans"><section id="personal"><p class="kicker">Personal</p><h2>$0</h2>
<p>Review recurring charges on one account, compare price changes and download your personal cancellation checklist. Your file stays on this device.</p>
<a class="secondary" href="/#analyzer">Open the analyzer</a></section>
<section id="cleanup"><p class="kicker">Year-end multi-card cleanup</p><h2>$29 <small>one time</small></h2>
<p>Receive a PDF of recurring costs across your cards and a CSV cancellation checklist. See which price changed and where to confirm the renewal.</p>
<figure class="sample-slip"><figcaption>Sample cancellation checklist <small>Fictional statement</small></figcaption>
<dl><div><dt>Design Finch · monthly</dt><dd>$12.00</dd></div><div><dt>Cloud Shelf · monthly</dt><dd>$8.00</dd></div><div class="sample-total"><dt>Full-year estimate</dt><dd>$240.00</dd></div></dl>
<p>Check Cloud Shelf’s renewal invoice. The latest payment rose from $7 to $8.</p></figure>
<a class="primary" href="{scope_link(29,'year-end cleanup')}">Request $29 scope &amp; invoice</a></section>
<section id="business"><p class="kicker">Managed business audit</p><h2>$99 <small>one time</small></h2>
<p>Receive a ranked renewal register and a cross-card exception list. Each exception includes the account, amount and evidence needed to resolve it.</p>
<figure class="sample-slip"><figcaption>Sample audit exception <small>Fictional accounts</small></figcaption>
<dl><div><dt>Team card A · Nov 3</dt><dd>$48.00</dd></div><div><dt>Team card B · Nov 4</dt><dd>$48.00</dd></div><div class="sample-total"><dt>Decision</dt><dd>Review</dd></div></dl>
<p>Both cards show Studio Seat. Match the invoice numbers and seat owners before treating either as duplicate spend.</p></figure>
<a class="primary" href="{scope_link(99,'business audit')}">Request $99 scope &amp; invoice</a></section></div>
<section class="prose"><h2>First scope response within 24 hours</h2><p>Tell us the number of accounts, date range and file types. Keep files out of the first email. We confirm deliverables, price, timing and redaction instructions before you choose whether to share CSVs or PDFs for offline review.</p>
<p>After scope confirmation, pay the Net-7 invoice by personal or business check, direct bank transfer or Zelle. Payment instructions arrive with the invoice.</p></section>'''

