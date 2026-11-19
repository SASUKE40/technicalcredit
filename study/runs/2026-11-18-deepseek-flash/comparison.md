
> technicalcredit@0.0.1 pilot
> node esbuild.js && esbuild scripts/pilot.ts --bundle --platform=node --external:@anthropic-ai/sdk --external:dotenv --alias:web-tree-sitter=./node_modules/web-tree-sitter/web-tree-sitter.cjs --outfile=dist/pilot.js --log-level=warning && node dist/pilot.js compare study/runs/2026-11-17-sonnet-4-6-5fedccc study/runs/2026-11-18-deepseek-flash

[watch] build started
[watch] build finished
# Run comparison: 2026-11-17-sonnet-4-6-5fedccc vs 2026-11-18-deepseek-flash

Baselines on the same labels: always-yes F1 19.6%, always-no accuracy 89.1%.

| Metric | 2026-11-17-sonnet-4-6-5fedccc | 2026-11-18-deepseek-flash |
| --- | --- | --- |
| Requested model | claude-sonnet-4-6 | deepseek-flash |
| Returned model(s) | claude-sonnet-4-6 | deepseek-flash |
| API host | not recorded | api.deepseek.com |
| Temperature | 0 | 0 |
| Thinking | not recorded | disabled |
| Commit | 5fedccc | cf6cf0c |
| Calls (errors) | 240 (0) | 240 (0) |
| Pair flip rate | 2.1% | 4.2% |
| Pooled precision | 20.0% | 33.3% |
| Pooled recall | 40.0% | 80.0% |
| Pooled F1 | 26.7% | 47.1% |
| Pooled accuracy | 76.1% | 80.4% |
| Item accuracy | 4 / 6 | 4 / 6 |
| Primary category hits | 2 / 3 | 2 / 3 |
| Twins discriminated | 2 / 3 | 2 / 3 |
| Category drift | 62.3% | 47.9% |
| Latency p50 | 7.6 s | 2.5 s |
| Latency p95 | 9.1 s | 3.5 s |
| Cost per analysis | $0.055 | $0.002 |
| Cost total | $1.66 | $0.07 |
| H1 | pass (2.1%) | pass (4.2%) |
| H2 | pass (2/3) | pass (2/3) |
| H3 | pass (2/3) | pass (2/3) |
| H4 | fail (F1 26.7% vs 19.6%; accuracy 76.1% vs 89.1%) | fail (F1 47.1% vs 19.6%; accuracy 80.4% vs 89.1%) |
| H5 | fail (66.7% vs 66.7%) | fail (66.7% vs 66.7%) |
| H6 | pass (9.1 s) | pass (3.5 s) |

## Do the models give the same verdict?

Majority verdicts agree on 41 of 48 (item, category) pairs (85.4%).

Against the labels (yes/no labels only):

- Both right: 33
- Both wrong: 7
- Only 2026-11-17-sonnet-4-6-5fedccc right: 2
- Only 2026-11-18-deepseek-flash right: 4

| Item | Category | Label | 2026-11-17-sonnet-4-6-5fedccc | 2026-11-18-deepseek-flash |
| --- | --- | --- | --- | --- |
| adapter-credit | modularity | unsure | no | TC |
| adapter-credit | api-stability | no | TC | no |
| observer-credit | abstraction | yes | no | TC |
| observer-credit | api-stability | no | TC | no |
| observer-credit | reusability | no | no | TC |
| observer-no-credit | abstraction | no | no | TC |
| strategy-credit | abstraction | yes | no | TC |
