# Release test record for v1.0.3

The public source was copied into an empty directory and built with Python 3.12.7. Node.js v24.22.1 ran the full suite on December 10, 2026 UTC. The build wrote 35 HTML pages. All 40 tests passed with zero failures, skips or cancellations. This record describes that release run.

## Reproduce from the downloaded repository

```sh
python source_release.py checkout
cd checkout
python -B build.py
node --test test-engine.cjs test-savings.cjs test-expense.cjs
```

The SHA-256 digest of `engine.js` in the portable source is `d07d72cb67b16d99f96cfda87719fcdba5391a9e852ec64a287da21923e71093`. The package verifies its compressed contents before extraction. All sample records in the suite are synthetic.
