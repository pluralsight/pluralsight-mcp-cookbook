# Input record

One JSON file per run. `scripts/productivity.py` reads it and the units file it points to. Anything not listed here is ignored by the script but kept in the hash, so notes are part of the record.

| Field | Required | Meaning |
|---|---|---|
| `recipe_version` | yes | `"0.1"` |
| `group.name` | yes | The team that learned, in the customer's words |
| `group.headcount` | yes | People doing the work, confirmed with the customer |
| `group.source` | yes | `customer` or `pluralsight` |
| `comparison.grade` | yes | `A`, `B` or `C` |
| `comparison.name` | A | The team that didn't take the training |
| `comparison.headcount` | A | Its headcount |
| `pre_window.start`, `.end` | A, B | YYYY-MM-DD. Before the learning |
| `post_window.start`, `.end` | yes | YYYY-MM-DD. After the learning substantially finished |
| `period` | no | `month` (default) or `week`. The bucket for trends |
| `effort_method` | no | `throughput` (default) or `logged` |
| `standard_hours_per_week` | throughput, A or B | Usually 40 |
| `share_of_time_on_this_work` | throughput, A or B | Above 0, at most 1. The input that matters most |
| `work_unit.system`, `.type` | yes | For the report, e.g. `jira`, `story` |
| `work_unit.size_band` | no | If set, only units with this exact `size_band` count |
| `learning_hours.seconds` | one of | Pluralsight `totalTime` exactly as returned, in seconds. The script converts it |
| `learning_hours.value` | one of | Hours, only when `source` is `customer`. The script refuses Pluralsight time given in hours |
| `learning_hours.source` | yes | `pluralsight` or `customer` |
| `loaded_rate.value`, `.basis`, `.source` | yes | Fully loaded cost per hour, and how it was built |
| `learner_loaded_rate.value` | no | Only if the people learning differ from the people doing the work |
| `price.amount` | no | Contract amount. Null leaves price out and the result says so |
| `price.period_months` | if amount | Contract term in months |
| `price.seats_covered` | no | If set, price is allocated by `group.headcount / seats_covered` |
| `price.eup.rate_per_engaged_user` | no | Placeholder. EUP price per engaged user for one contract term |
| `price.eup.committed_minimum` | no | Placeholder. EUP minimum for one term. Used when engagement comes in under it |
| `engagement.group_engaged_users` | for pricing bases | Pluralsight `engagedUsers` for the group, a whole number exactly as returned |
| `engagement.plan_engaged_users` | for pricing bases | Pluralsight `engagedUsers` for the whole plan, same window |
| `engagement.source` | for pricing bases | `pluralsight` |
| `attribution_fraction` | C | 0 to 1. For A and B it defaults to 1.0, because the comparison does that job |
| `estimate.hours_saved_per_unit.low`, `.likely`, `.high` | C | Customer's estimate |
| `estimate.confidence` | C | Above 0, at most 1 |
| `min_pre_points` | no | Grade B minimum, default 8 |
| `pretrend_tolerance` | no | Grade A parallel-trend tolerance, default 0.05 log units per period |
| `seed` | yes | Run date as YYYYMMDD. Keep it, it makes the range reproducible |
| `draws` | no | Default 2000 |
| `units_file` | yes | Path to `units.csv`, relative to the record |
| `notes` | no | Sampling, other changes in the windows, ranges the customer gave |

## Output fields worth knowing

- `status`: `measured`, `directional` (the change is smaller than the data can detect) or `estimate` (grade C).
- `effect_pct_change_per_unit` and `min_detectable_pct_change_per_unit`: the observed change and the smallest change this data could reliably detect.
- `break_even`: hours saved needed to pay back, and the per-unit change that implies.
- `sensitivity`: ROI at minus and plus 20% on each input, largest swing first.
- `price_bases`: only when `engagement` is set. The price allocated to the group, the investment, ROI and break-even under each basis: `named_per_seat` (the headline), `named_per_engaged_user` (the same contract spread over the people who learned) and `eup` (if an EUP rate is given). Hours saved and capacity value are the same in every row.
- `usage_line`: full contract cost for the window, shown once.
- `input_hash`, `output_hash`, `script_version`: what lets anyone rerun it and get the same bytes.
