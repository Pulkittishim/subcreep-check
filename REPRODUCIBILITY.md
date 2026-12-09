# Release test record for v1.0.2

The public source was copied into an empty directory and built with Python 3.12.7. Node.js v24.22.1 ran the full suite on December 9, 2026 UTC. The build wrote 28 HTML pages. All 37 tests passed with zero failures, skips or cancellations. This record describes that release run.

## Reproduce from the downloaded repository

```sh
python source_release.py checkout
cd checkout
python -B build.py
node --test test-engine.cjs test-savings.cjs
```

The SHA-256 digest of `engine.js` in the portable source is `ffd8bd2f81129a7a018d5fabae90a7890a79f861c94fd85228646a9ce27e5523`. The package verifies its compressed contents before extraction. All sample records in the suite are synthetic.
