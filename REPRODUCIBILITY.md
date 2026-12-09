# Release test record for v1.0.1

The public source was copied into an empty directory and built with Python 3.12.7. Node.js v24.22.1 ran the full suite on December 9, 2026 UTC. The build wrote 28 HTML pages. All 35 tests passed with zero failures, skips or cancellations. This record describes that release run.

## Reproduce from the downloaded repository

```sh
python source_release.py checkout
cd checkout
python -B build.py
node --test test-engine.cjs test-savings.cjs
```

The SHA-256 digest of `engine.js` in the portable source is `24f08b29e11567bfbdfb8cbde0f8351ffcd4d2639f9162a13ba457d1a926cce6`. The package verifies its compressed contents before extraction. All sample records in the suite are synthetic.
