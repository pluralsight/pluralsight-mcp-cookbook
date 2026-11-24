# ps-roi-productivity-intake: release notes

Companion to `build-ps-roi-report-skill`.

## v0.1.0 (2026-11-24)

First release.

### What it does
- Interviews the customer, fills one fixed input record, and runs `scripts/productivity.py`, instead of generating a custom SKILL.md for each customer
- Same method for every customer. Customers choose the inputs, never the formula
- Writes the report from the script's output only. The model does no arithmetic
- Learning time goes in as seconds, exactly as Pluralsight reports it (`totalTimeSummary`, `totalTime`). The script converts it to hours and refuses Pluralsight learning time given in hours

### The calculation
- Investment = price (allocated to the group, prorated to the window) + learning hours × loaded rate
- Return = hours saved × loaded rate, labeled "capacity value," not savings
- ROI % = (return − investment) / investment
- Hours saved measured against a comparison, never against zero
- Three grades, printed next to the number:
  - A: a team that didn't take the training (difference in differences)
  - B: the team's own pre-period trend (8+ points)
  - C: discounted customer estimate (labeled an estimate)
- Effort, not elapsed time: throughput by default (person-hours / units), logged effort when the tool records it
- Minimum detectable change check. Below it, the result is labeled directional
- P10 / P50 / P90 range with a fixed seed
- Break-even line on every result
- Sensitivity ranking: ROI at ±20% on each input
- ROI under each pricing basis, side by side: named per seat, named per engaged user, and engaged-user pricing. Only the price side changes, hours saved stays the same
- Input hash, output hash and script version on every result. The same record gives the same output, byte for byte

### Interview
- Checks first for a connected system with dated, completed work
- Picks a work unit and size band
- Chooses a comparison and grade, including the trap of tools and training arriving together
- Asks for effort, with share of time as a range
- Scopes the outside source to the same people and period as the learning, applies a roughly 2× size rule between groups, and validates the outside data before using it
- Never puts learner names, emails or user IDs in a report

### Differences from build-ps-roi-report-skill
- ROI is always shown, with break-even, even when the result is directional
- The headline is scoped to the group that learned. The full contract cost is shown once as a usage line
- Reports are not Pluralsight-branded

### Known limitations
- Empty analytics results (0 rows, no team prompt) can't be told apart: no team, no activity, or no plan
- `statusCategory = Done` in Jira includes Cancelled. Filter `resolution = Done`
- No path yet for unsized work (no story points)
- Jira pages at 50, so the intake must page to the full count
- Assumes learning has a defined window. Continuous learning needs a dose-response approach
- Throughput ranges assume Poisson variation, so they're probably too narrow
- Headcount is assumed constant within each window
- No uncertainty is modeled on the investment side
- Unused licenses are not added to the return. That's avoided cost, which stays out of the model
- Not modeled: whether engaged-user pricing gets more people learning. That needs before-and-after data from accounts that switched

### Not tested yet
- A real end-to-end run with Pluralsight learning data and matching work data
