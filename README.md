# SubCreep Check

[![Release test record](release-tests.svg)](REPRODUCIBILITY.md)

Find which subscriptions renewed, which prices went up and which charges deserve a second look. Drop a bank CSV, confirm its columns, and review the source rows on your own device. No bank login is needed.

[Open the free analyzer](https://subcreep-check.pulkitmagesh2021.chatgpt.site/)

For year-end records, [open the freelance expense organizer](https://subcreep-check.pulkitmagesh2021.chatgpt.site/2026-freelancer-expense-csv-categorizer/). Review each purchase, keep personal rows out of the business total, and export the reviewed CSV or print a summary for your accountant.

![SubCreep Check on a desktop, with the synthetic statement ready to try](https://github.com/user-attachments/assets/617c6659-07ea-4172-85a3-7da6d688f202)

## Try it in one minute

Choose **Try Sample Statement**. The fictional account has nine recurring merchants with an annualized total of **$2,014.64**, three price increases and one possible duplicate. Expand a merchant to compare individual dates and amounts. Select the renewals you want to review, export a checklist, or download the PNG summary. Merchant names on the PNG are off by default.

![Locally generated share card showing only totals from a synthetic test statement](https://github.com/user-attachments/assets/e6ee9643-598e-4c5a-9114-0d71b06bb2d4)

## Reproduce the build

Use Python 3.10+ and a current Node.js LTS. The build uses Python's standard library. The tests use Node's built-in test runner. The [self-contained source release](source_release.py) includes the original images, synthetic fixtures and tests. No package installation or API keys are required.

```sh
python source_release.py checkout
cd checkout
python -B build.py
npm test
python -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open `http://127.0.0.1:8000/`. The build creates 35 static pages. `engine.js` reads and normalizes statement rows. `sample.js` creates the fictional 12-month dataset. `exports.js` draws the share card and produces the checklist with formula-safe cells.

## Disconnect Wi-Fi and verify 0 network requests in DevTools

1. Load the analyzer and wait for the initial page and its assets to finish.
2. Open DevTools → Network, select **All**, and clear the log. Disconnect Wi-Fi or choose **Offline** in the Network panel.
3. Drop one of the synthetic fixtures, such as `citibank.csv`, confirm the columns and run the analyzer. Expand a result, download the PNG and checklist, and use **Clear Statement Data Now**.
4. The results should work offline. No HTTP or WebSocket request should appear during those actions. A download saved from a local browser blob stays on the device.

## What the fixtures establish

The thirteen invented CSV fixtures cover twelve new bank/fintech guide families, including separate Fidelity and Schwab examples. `layouts.json` lists the format, source and test expectations. The suite also covers Chase, American Express, Capital One, Bank of America, Apple Card, PayPal and custom inputs. Amounts are compared in integer cents. Ambiguous signs and column mappings require confirmation.

Commas inside a merchant memo can appear in a semicolon- or tab-delimited statement. The parser uses bank headers or date-first transaction rows to identify the separator. An Excel `sep=;` line explicitly selects semicolons, and source-row references include that physical line.

A regular payment can be rent, a transfer or another recurring purchase. An apparent duplicate could be two legitimate purchases. Compare the original rows before changing an account or disputing a charge. Annualized costs project the latest observed cadence.

Brokerage trades and transfers are excluded from subscription totals. Separate accounts before reviewing a brokerage export. A processor name alone cannot identify a merchant. Select your review candidates before printing to keep the checklist focused on those renewals.

[Reporting an issue](SECURITY.md) · [Contribution guide](CONTRIBUTING.md) · [MIT license](LICENSE)
