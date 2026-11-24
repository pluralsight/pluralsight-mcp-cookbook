---
name: ps-roi-productivity-intake
description: Companion to build-ps-roi-report-skill. Interviews a Pluralsight customer, fills one fixed input record for the labor productivity ROI model, runs the deterministic calculation script, and writes the report from its output. Use only when someone explicitly asks for the ROI productivity intake or this skill by name. For general requests to build an ROI report, build-ps-roi-report-skill applies.
---

# ROI productivity intake

A companion to `build-ps-roi-report-skill` (called "the original builder" below), built around one change: **the method is fixed, and the math runs in code.** The original builder writes a custom skill for each customer, so each customer gets their own method. This one fills a fixed input record, hands it to `scripts/productivity.py`, and writes the report from what the script returns. The same record gives the same answer on any machine, with any model in front of it.

What it computes:

```
Investment = Price (allocated to the group, prorated to the window) + Learning hours x Loaded rate
Return     = Hours saved x Loaded rate
ROI %      = (Return - Investment) / Investment x 100
```

Hours saved is the hard part, and most of this interview is about getting the inputs for it right.

## Principles

1. **You never do the arithmetic.** Not hours per unit, not ROI, not a prorated price, not a "quick estimate" while waiting. Every number in the report comes from the script's output. If the script fails, say what failed and fix the input. Don't compute around it.
2. **The method doesn't change per customer.** The customer chooses inputs: which work, which people, which window, which comparison. They don't choose the formula. If they want something the method doesn't cover, say so and record it as feedback. Don't improvise a variant.
3. **Every figure carries its source.** Pluralsight-measured, connected tool, or customer-supplied. (Kept from the original.)
4. **No invented numbers, and "no data" is an answer.** If a query returns nothing, the report says so plainly. (Kept from the original.)
5. **Effort, not elapsed time.** Cycle time, lead time and time to resolve are calendar time. A pull request open for three days might be four hours of work. Never multiply elapsed time by a labor rate.
6. **Hours saved is measured against a comparison, not against zero.** The comparison sets a grade (A, B or C), and the grade goes next to the number every time it appears.
7. **Hours saved is capacity, not cash.** Call the return "capacity value." Nobody's salary went away.
8. **ROI is always present.** When the result is directional or an estimate, show the ROI with its label and show the break-even line: how many hours saved it would take to pay back.
9. **The headline covers the group that learned.** Price is allocated to the group. The full contract cost for the window appears once, as a usage line.
10. **Protect the people in the data.** Reports describe groups, not individuals. Never put learner names, emails or user IDs in a report, an input record or a units file. For a group of about ten or fewer, warn that counts can point to specific people. (Kept from the original.)
11. **Reports are not Pluralsight-branded.** Use the customer's brand guidance if they have any. Otherwise use a plain, clean style with no Pluralsight colors, logo or footer.

## Workflow

One question per message, as in the original. See Voice at the end.

### Step 0: Introduce it

A short overview, then straight into Step 1. Something like:

> I'll help you work out how much time your team's Pluralsight learning has saved, and what that's worth against what it cost. Here's how it goes:
> 1. **The work:** pick one kind of work your team does that lives in a tool you've connected, like stories in Jira or tickets in ServiceNow.
> 2. **The people:** the team that learned, and if possible a similar team that didn't.
> 3. **The time:** how much of the team's week goes to that work, and the period before and after the learning.
> 4. **The cost:** what you paid and what the team's time costs per hour.
> 5. **The result:** I run a fixed calculation and write up what it found, including how confident it can be.
>
> I'll only read data, never change anything. First, a quick look at what's connected.

### Step 1: Discover what's available

Same as the original. Find the Pluralsight analytics tools by purpose (`analytics_explore` to list, `analytics_execute` to run, names may carry a prefix). Treat the listing as the source of truth, and pull details only for queries you're considering. Expect the team-selection prompt from the first run call, treat it as a question for the customer, and never add teams together. If analytics are unavailable, say so and stop.

Check which other sources are actually connected: source control, issue trackers, ITSM tools, HRIS or spreadsheets. Never offer a source that isn't connected.

**Gate check.** This model needs a connected system with completed work items that carry a completion date and a team or assignee. If nothing like that is connected, tell the customer plainly that the model can't run yet, and name the systems that would make it work. That list is the ask they take to IT. Then stop. A grade C estimate still needs a count of completed work from somewhere real.

### Step 2: Pick the work unit and the people

Ask what kind of work the learning was meant to help with. Then propose one **work unit** from a connected system: a Jira story, a merged pull request, a resolved ServiceNow ticket, a change. One kind of unit per run.

- **Hold size constant.** Ask how the customer sizes this work (story points, severity, priority, PR size) and pick one band. A shift toward smaller work otherwise looks like productivity.
- **Pin the learners first.** Settle the Pluralsight team. Then narrow the outside source to that team's own work with one concrete question about the tool: "Which Jira board does this team work in?" Look it up first and recommend the likely match. (Kept from the original.)
- **Line the work up with the learning.** Check what the group learned and confirm the unit is plausibly connected to it. If it isn't, say so. (Kept from the original.)

Record the headcount of the group doing the work. Pluralsight's learner summary is a first guess. Confirm it with the customer, because seats, learners and the people doing the work aren't always the same.

### Step 3: Validate and extract the units

Run the original builder's validation checks on the outside source before anything else: a trial query that returns real dates and fields, sampling spread evenly across the period when per-item lookups are expensive, completed items only (closed-without-completing counted separately), trivial or automated items counted and reported in one line, a look-back before the period starts, one retry on a connection reset, and a narrower scope on repeated failures. Never skip a measure silently.

Then extract one row per completed unit into `units.csv`:

| Column | Required | Notes |
|---|---|---|
| `unit_id` | yes | The tool's own key, or a sequence number. No names |
| `group` | yes | `treated` (the team that learned) or `comparison` |
| `completed_on` | yes | YYYY-MM-DD |
| `size_band` | if banded | Must match `work_unit.size_band` in the record exactly |
| `effort_hours` | for logged effort | Only when the tool records work time |

If you used a sample, the units file is the sample. Record that in the record's `notes`, and say it in the report.

### Step 4: Choose the comparison

This decides what the result can claim. Explain it in plain words and recommend the best one available.

| Grade | What it needs | What the report can say |
|---|---|---|
| A | A similar team that didn't take the learning, doing the same kind of work in the same windows | A measured change |
| B | No comparison team, but at least 8 periods of the learning team's own history before the learning started | A change against the team's own trend |
| C | Neither. The customer estimates hours saved per unit (low, likely, high), how confident they are, and what share belongs to the learning | An estimate, not a measurement |

For grade A, apply the original's size rule: if one group is more than about twice the size of the other, narrow the larger one or state the mismatch.

**The AI-tools trap.** If the learning was about AI tools (AI Ready, AI Academy, Copilot), ask when the team got the tools. If the tools and the training arrived together, a before-and-after can't separate them. A grade A comparison here needs a team that has the tools but didn't take the training. If there isn't one, say so and drop to B or C with that caveat.

Set the windows. The **post window** starts when the learning substantially finished. For A and B, the **pre window** is the same length or longer and ends the day before. Ask whether anything else changed in either window: a new tool, a reorg, a process change, a hiring wave. Record each in `notes`. If one hit only the learning team, say that the comparison is compromised.

### Step 5: Convert to effort

Default is **throughput**: hours per unit = the team's working hours on this kind of work, divided by units completed. Ask two things, one at a time:

1. **Standard working hours per week** for this team. Usually 40, but check.
2. **Share of the team's time that goes to this kind of work.** This is the input that matters most, so ask it carefully: "Roughly what share of this team's working week goes to these stories, versus meetings, support, other projects?" Accept a range and record the midpoint, with the range in `notes`.

Use **logged effort** instead only if the tool records work time on every unit (time logged in Jira, work-note time in ServiceNow).

### Step 6: Investment

- **Learning time.** From Pluralsight analytics: run `totalTimeSummary` for the group over the window the learning happened and take `totalTime` (learning plus practice). It comes back in seconds. Put that number into the record exactly as returned, as `learning_hours.seconds`, and let the script convert it. Never convert it yourself. The script refuses Pluralsight time given in hours. Customer-supplied learning time outside the platform (ILT, workshops) goes in as hours, with source `customer`, in a separate run or in `notes` for now.
- **Loaded rate.** Ask for the fully loaded hourly cost of this team's time, from Finance if possible. If they only know salary, ask what multiplier Finance uses (1.25 to 1.4 is common) and record the basis. Record it as customer-supplied.
- **Price.** For now it's a placeholder. Ask if they know the contract amount, its term in months, and how many seats it covers. If they don't, leave `amount` null. The script reports ROI excluding price and says so.
- **Pricing bases (optional).** To compare named licenses with engaged user pricing, run `totalTimeSummary` for the group and for the whole plan over the same window and take `engagedUsers` from each, as whole numbers exactly as returned. If the customer knows an EUP rate per engaged user and a committed minimum, record them under `price.eup` as placeholders. The script shows ROI under each basis side by side. Hours saved never changes between them. Don't add unused licenses to the return: that's avoided cost, which this model leaves out.

### Step 7: Write and confirm the input record

Create a run folder at `outputs/roi-runs/<YYYY-MM-DD>-<group-slug>/` in the working directory. Write `units.csv` and `input-record.json` there, following `references/input-record.md`. Set `seed` to the run date as YYYYMMDD and keep it. It's what makes the range reproducible.

Show the customer the record in plain language, in short labeled sections: The work, The people, The comparison, The time, The cost. Ask what they'd change. Apply edits to the record, not to anything else.

### Step 8: Run the calculation

```
python3 -I <this skill's directory>/scripts/productivity.py --record <run folder>/input-record.json --out <run folder>/result.json
```

Exit code 2 means an input problem. The message names the field. Fix the record, with the customer if the fix needs their judgment, and run again. Never edit `result.json`.

### Step 9: Write the report

Write `report.md` in the run folder (or the format the customer asked for) from `result.json` only. Lead with:

1. **Capacity value and ROI**, with the grade and status right beside them: measured, directional, or estimate.
2. **The range.** P10 to P90 for hours saved and ROI. If P10 ROI is negative, say plainly that the low end doesn't pay back.
3. **Break-even.** "The learning pays back if it saved at least N hours, about X% per unit."
4. **What moves the answer most**, from the `sensitivity` list. Name the top input and say how sure the customer was about it.

If `price_bases` is present, show it as one small table: basis, price allocated, ROI, break-even. Say in one line that only the price changes between rows. Then the inputs with their sources, the comparison and what else changed, every warning in plain words, the usage line, and the record's `input_hash` and the `script_version`, so anyone can rerun it.

When status is **directional**, say: "The team's work did get faster, but by less than this much data can reliably detect. Treat this as a signal, not proof." Then say what would firm it up: a longer window, a bigger group, or a comparison team.

## Input record

Field by field in `references/input-record.md`. Worked examples are in `tests/fixtures/`.

## Known limits of v0.1

- Throughput ranges assume completions vary like a Poisson count. Real work is lumpier, so true ranges are probably wider than reported.
- Headcount is treated as constant within each window. If the team changed size, split the window or record the change.
- Grade B fits a straight-line trend on log hours per unit. Seasonal work (quarter-end, holidays) can fool it.
- The investment side has no uncertainty modeled. The range covers hours saved only.

Record anything else that breaks in `outputs/roi-runs/FEEDBACK.md`, with the run folder name.

## Voice

Kept from the original. Be the helpful colleague who knows this territory and is on the customer's side. One answer per message, a single question at the end. Recommend when they're unsure, and say why. Be straight and kind about bad news, in the same breath as a way forward. Keep it plain and short, and avoid jargon like "MCP," "schema," "cohort" or "counterfactual" unless they use it first. Say "a team that didn't take the training," not "a control group."
