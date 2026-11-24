#!/usr/bin/env python3
"""Labor productivity ROI: the fixed calculation.

Input record (JSON) and a unit-level CSV in, result (JSON) out. No model calls,
standard library only. The same record and units file give a byte-identical
result on any machine.

Roll-up:
    Investment = Price (allocated, prorated) + Learning hours x Learner loaded rate
    Return     = Hours saved x Work loaded rate
    ROI %      = (Return - Investment) / Investment x 100

Hours saved = units completed by the trained group in the post window
              x (counterfactual hours per unit - actual hours per unit)
              x attribution fraction

Usage:
    python3 productivity.py --record input-record.json [--out result.json]

Reproducibility: random draws use only random.Random(seed).random(), the one
method Python guarantees produces the same sequence across versions. Poisson,
normal, and triangular draws are built on it here rather than taken from the
library, whose other methods can change between releases.
"""

import argparse
import csv
import hashlib
import json
import math
import os
import random
import sys
from datetime import date, timedelta

SCRIPT_VERSION = "0.1.0"
Z_MDE = 1.959964 + 0.841621  # two-sided alpha 0.05, power 0.80
SMALL_CELL = 30


class InputError(Exception):
    pass


# ---------- deterministic random draws ----------

class Draws:
    def __init__(self, seed):
        self._r = random.Random(seed)

    def u(self):
        return self._r.random()

    def normal(self):
        u1 = self.u() or 1e-12
        u2 = self.u()
        return math.sqrt(-2.0 * math.log(u1)) * math.cos(2.0 * math.pi * u2)

    def poisson(self, lam):
        if lam <= 0:
            return 0
        if lam < 30:
            limit, k, p = math.exp(-lam), 0, 1.0
            while True:
                p *= self.u()
                if p <= limit:
                    return k
                k += 1
        return max(0, int(round(lam + math.sqrt(lam) * self.normal())))

    def index(self, n):
        return min(n - 1, int(self.u() * n))

    def triangular(self, lo, mode, hi):
        if hi <= lo:
            return lo
        u, c = self.u(), (mode - lo) / (hi - lo)
        if u < c:
            return lo + math.sqrt(u * (hi - lo) * (mode - lo))
        return hi - math.sqrt((1 - u) * (hi - lo) * (hi - mode))


# ---------- helpers ----------

def need(obj, path):
    cur = obj
    for key in path.split("."):
        if not isinstance(cur, dict) or cur.get(key) is None:
            raise InputError(f"missing required field: {path}")
        cur = cur[key]
    return cur


def iso(s, field):
    try:
        return date.fromisoformat(s)
    except (TypeError, ValueError):
        raise InputError(f"{field} must be a YYYY-MM-DD date, got {s!r}")


def window(rec, key):
    w = need(rec, key)
    start, end = iso(w.get("start"), f"{key}.start"), iso(w.get("end"), f"{key}.end")
    if end < start:
        raise InputError(f"{key} ends before it starts")
    return start, end


def periods(start, end, kind):
    out, cur = [], start
    while cur <= end:
        if kind == "week":
            nxt = cur + timedelta(days=7)
        else:
            nxt = date(cur.year + (cur.month == 12), 1 if cur.month == 12 else cur.month + 1, 1)
        stop = min(nxt - timedelta(days=1), end)
        out.append((cur, stop))
        cur = stop + timedelta(days=1)
    return out


def days(span):
    return (span[1] - span[0]).days + 1


def quantile(sorted_vals, q):
    if not sorted_vals:
        return None
    i = max(0, min(len(sorted_vals) - 1, int(math.ceil(q * len(sorted_vals))) - 1))
    return sorted_vals[i]


def ols(xs, ys):
    n = len(xs)
    mx, my = sum(xs) / n, sum(ys) / n
    sxx = sum((x - mx) ** 2 for x in xs)
    if sxx == 0:
        raise InputError("pre-period trend needs points at more than one time")
    b = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / sxx
    a = my - b * mx
    resid = [y - (a + b * x) for x, y in zip(xs, ys)]
    sigma2 = sum(r * r for r in resid) / (n - 2) if n > 2 else 0.0
    return a, b, mx, sxx, sigma2


def r(x, nd):
    return None if x is None else round(x, nd)


def canonical(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=True)


def learning_hours(rec):
    """Learning time in hours. Pluralsight reports seconds, and the conversion
    happens here so the model never does it."""
    lh = rec.get("learning_hours")
    if not isinstance(lh, dict):
        raise InputError("missing required field: learning_hours")
    has_s, has_h = lh.get("seconds") is not None, lh.get("value") is not None
    if has_s == has_h:
        raise InputError("learning_hours needs exactly one of seconds (as Pluralsight reports it) or value (hours, customer-supplied only)")
    source = need(rec, "learning_hours.source")
    if has_h and source == "pluralsight":
        raise InputError("learning_hours from Pluralsight must be passed as seconds, exactly as the query returned it, not converted")
    hours = float(lh["seconds"]) / 3600.0 if has_s else float(lh["value"])
    if hours < 0:
        raise InputError("learning_hours can't be negative")
    return hours


# ---------- loading ----------

def engagement(rec, headcount, warnings):
    """Engaged users for the group and the whole plan, from Pluralsight. Optional."""
    e = rec.get("engagement")
    if not e:
        return None
    group = need(rec, "engagement.group_engaged_users")
    plan = need(rec, "engagement.plan_engaged_users")
    source = need(rec, "engagement.source")
    if not (isinstance(group, int) and isinstance(plan, int)):
        raise InputError("engaged users must be whole numbers, exactly as Pluralsight returned them")
    if plan <= 0:
        raise InputError("engagement.plan_engaged_users must be above 0")
    if not 0 <= group <= plan:
        raise InputError("engagement.group_engaged_users must be between 0 and plan_engaged_users")
    if group > headcount:
        warnings.append("more engaged users in the group than its headcount; check that both describe the same people")
    return {"group": group, "plan": plan, "source": source}


def load(record_path):
    with open(record_path, "rb") as fh:
        rec_bytes = fh.read()
    try:
        rec = json.loads(rec_bytes)
    except json.JSONDecodeError as exc:
        raise InputError(f"input record is not valid JSON: {exc}")

    grade = need(rec, "comparison.grade")
    if grade not in ("A", "B", "C"):
        raise InputError("comparison.grade must be A, B or C")

    units_rel = need(rec, "units_file")
    units_path = units_rel if os.path.isabs(units_rel) else os.path.join(os.path.dirname(os.path.abspath(record_path)), units_rel)
    if not os.path.exists(units_path):
        raise InputError(f"units file not found: {units_path}")
    with open(units_path, "rb") as fh:
        units_bytes = fh.read()

    band = (rec.get("work_unit") or {}).get("size_band")
    units = []
    reader = csv.DictReader(units_bytes.decode("utf-8").splitlines())
    for col in ("unit_id", "group", "completed_on"):
        if col not in (reader.fieldnames or []):
            raise InputError(f"units file is missing column: {col}")
    for row in reader:
        if band is not None and (row.get("size_band") or None) != band:
            continue
        g = row["group"].strip().lower()
        if g not in ("treated", "comparison"):
            raise InputError(f"unit {row['unit_id']}: group must be treated or comparison")
        eff = row.get("effort_hours")
        units.append({
            "group": g,
            "on": iso(row["completed_on"].strip(), f"unit {row['unit_id']} completed_on"),
            "effort": float(eff) if eff not in (None, "") else None,
        })

    input_hash = hashlib.sha256(canonical(rec).encode() + b"\n" + units_bytes).hexdigest()
    return rec, units, input_hash


# ---------- the calculation ----------

class Model:
    def __init__(self, rec, units):
        self.rec = rec
        self.units = units
        self.grade = rec["comparison"]["grade"]
        self.method = rec.get("effort_method", "throughput")
        if self.method not in ("throughput", "logged"):
            raise InputError("effort_method must be throughput or logged")
        self.kind = rec.get("period", "month")
        if self.kind not in ("month", "week"):
            raise InputError("period must be month or week")
        self.post = window(rec, "post_window")
        self.pre = window(rec, "pre_window") if self.grade in ("A", "B") else None
        self.warnings = []

        self.headcount_t = float(need(rec, "group.headcount"))
        self.headcount_c = float(need(rec, "comparison.headcount")) if self.grade == "A" else None
        if self.method == "throughput" and self.grade in ("A", "B"):
            need(rec, "standard_hours_per_week")
            share = need(rec, "share_of_time_on_this_work")
            if not 0 < share <= 1:
                raise InputError("share_of_time_on_this_work must be above 0 and at most 1")

        attr = rec.get("attribution_fraction")
        if self.grade == "C" and attr is None:
            raise InputError("grade C needs an explicit attribution_fraction")
        if attr is not None and not 0 <= attr <= 1:
            raise InputError("attribution_fraction must be between 0 and 1")
        if attr is None:
            self.warnings.append("attribution_fraction not set; the comparison carries attribution, so it defaults to 1.0")

        need(rec, "loaded_rate.value")
        self.learning_hours = learning_hours(rec)
        self.engagement = engagement(rec, self.headcount_t, self.warnings)

        if self.grade == "A" and self.headcount_c:
            ratio = max(self.headcount_t, self.headcount_c) / min(self.headcount_t, self.headcount_c)
            if ratio > 2:
                self.warnings.append(f"treated and comparison groups differ in size by {ratio:.1f}x; narrow the larger group or state the mismatch")

    # parameters that the sensitivity pass can move
    def params(self, **over):
        rec = self.rec
        p = {
            "loaded_rate": float(rec["loaded_rate"]["value"]),
            "learner_rate": float((rec.get("learner_loaded_rate") or {}).get("value") or rec["loaded_rate"]["value"]),
            "learning_hours": self.learning_hours,
            "price_amount": (rec.get("price") or {}).get("amount"),
            "attribution": rec.get("attribution_fraction") if rec.get("attribution_fraction") is not None else 1.0,
            "share": float(rec.get("share_of_time_on_this_work") or 1.0),
            "std_hours": float(rec.get("standard_hours_per_week") or 40.0),
        }
        for k, v in over.items():
            p[k] = v
        return p

    def person_hours(self, headcount, span, p):
        return headcount * (p["std_hours"] / 7.0) * days(span) * p["share"]

    def in_span(self, group, span):
        return [u for u in self.units if u["group"] == group and span[0] <= u["on"] <= span[1]]

    # hours per unit for a cell, given its count (or efforts) and span
    def hpu(self, group, span, p, count=None, efforts=None):
        if self.method == "throughput":
            n = count if count is not None else len(self.in_span(group, span))
            if n == 0:
                return None
            hc = self.headcount_t if group == "treated" else self.headcount_c
            return self.person_hours(hc, span, p) / n
        eff = efforts if efforts is not None else [u["effort"] for u in self.in_span(group, span)]
        if any(e is None for e in eff):
            raise InputError("effort_method logged needs effort_hours on every unit")
        return (sum(eff) / len(eff)) if eff else None

    # ----- grade A: difference in differences on log hours per unit -----

    def cells_a(self):
        return {(g, w): self.in_span(g, span)
                for g in ("treated", "comparison")
                for w, span in (("pre", self.pre), ("post", self.post))}

    def solve_a(self, p, counts=None, efforts=None):
        spans = {"pre": self.pre, "post": self.post}
        h = {}
        for g in ("treated", "comparison"):
            for w in ("pre", "post"):
                key = (g, w)
                h[key] = self.hpu(g, spans[w], p,
                                  count=None if counts is None else counts[key],
                                  efforts=None if efforts is None else efforts[key])
                if h[key] is None:
                    return None
        cf = h[("treated", "pre")] * h[("comparison", "post")] / h[("comparison", "pre")]
        n_post = counts[("treated", "post")] if counts else len(self.in_span("treated", self.post))
        actual = h[("treated", "post")]
        return {
            "hpu": h, "counterfactual_hpu": cf, "actual_hpu": actual,
            "units_post": n_post, "baseline_hours": n_post * cf,
            "effect_log": math.log(cf) - math.log(actual),
            "hours_saved": n_post * (cf - actual) * p["attribution"],
        }

    def se_a(self, cells):
        if self.method == "throughput":
            return math.sqrt(sum(1.0 / len(v) for v in cells.values()))
        total = 0.0
        for v in cells.values():
            e = [u["effort"] for u in v]
            m = sum(e) / len(e)
            var = sum((x - m) ** 2 for x in e) / (len(e) - 1) if len(e) > 1 else 0.0
            total += var / (m * m * len(e))
        return math.sqrt(total)

    def pretrend_a(self, p):
        slopes = {}
        for g in ("treated", "comparison"):
            xs, ys = [], []
            for i, span in enumerate(periods(self.pre[0], self.pre[1], self.kind)):
                v = self.hpu(g, span, p)
                if v:
                    xs.append(i)
                    ys.append(math.log(v))
            if len(xs) < 3:
                self.warnings.append(f"fewer than 3 pre-period points for the {g} group; parallel trends not checked")
                return None
            slopes[g] = ols(xs, ys)[1]
        diff = slopes["treated"] - slopes["comparison"]
        limit = float(self.rec.get("pretrend_tolerance", 0.05))
        if abs(diff) > limit:
            self.warnings.append(f"pre-period trends differ by {diff:.3f} log units per period (tolerance {limit}); the comparison group may not be a fair counterfactual")
        return {"treated_slope": r(slopes["treated"], 4), "comparison_slope": r(slopes["comparison"], 4), "difference": r(diff, 4), "tolerance": limit}

    # ----- grade B: the trained group's own pre-period trend -----

    def series_b(self, p, counts=None, efforts=None):
        pre_p = periods(self.pre[0], self.pre[1], self.kind)
        post_p = periods(self.post[0], self.post[1], self.kind)
        xs, ys = [], []
        for i, span in enumerate(pre_p):
            v = self.hpu("treated", span, p,
                         count=None if counts is None else counts[("pre", i)],
                         efforts=None if efforts is None else efforts[("pre", i)])
            if v:
                xs.append(i)
                ys.append(math.log(v))
        post = []
        for j, span in enumerate(post_p):
            n = counts[("post", j)] if counts else len(self.in_span("treated", span))
            v = self.hpu("treated", span, p,
                         count=None if counts is None else n,
                         efforts=None if efforts is None else efforts[("post", j)])
            post.append((len(pre_p) + j, n, v))
        return xs, ys, post

    def solve_b(self, p, counts=None, efforts=None):
        xs, ys, post = self.series_b(p, counts, efforts)
        if len(xs) < 3:
            return None
        a, b, mx, sxx, sigma2 = ols(xs, ys)
        saved = base = 0.0
        logs, units, post_x = [], 0, []
        for x, n, v in post:
            if not v:
                continue
            cf = math.exp(a + b * x)
            saved += n * (cf - v)
            base += n * cf
            units += n
            logs.append(math.log(cf) - math.log(v))
            post_x.append(x)
        if not logs:
            return None
        return {
            "trend": {"intercept": a, "slope": b, "residual_variance": sigma2, "pre_points": len(xs)},
            "units_post": units, "baseline_hours": base,
            "effect_log": sum(logs) / len(logs),
            "hours_saved": saved * p["attribution"],
            "_mde_terms": (sigma2, len(xs), len(post_x), mx, sum(post_x) / len(post_x), sxx),
        }

    # ----- grade C: discounted customer estimate -----

    def solve_c(self, p, per_unit=None):
        est = need(self.rec, "estimate.hours_saved_per_unit")
        conf = float(need(self.rec, "estimate.confidence"))
        if not 0 < conf <= 1:
            raise InputError("estimate.confidence must be above 0 and at most 1")
        n = len(self.in_span("treated", self.post))
        if n == 0:
            raise InputError("no treated units in the post window")
        per = per_unit if per_unit is not None else float(est["likely"])
        return {"units_post": n, "baseline_hours": None, "effect_log": None,
                "hours_saved": n * per * conf * p["attribution"], "confidence": conf}

    # ----- money -----

    def money(self, hours_saved, p, price_alloc=None, basis=None):
        price = self.rec.get("price") or {}
        post_days = days(self.post)
        price_full = None
        if basis is None and p["price_amount"] is not None:
            period_days = float(need(price, "period_months")) * 365.25 / 12.0
            price_full = float(p["price_amount"]) * post_days / period_days
            seats = price.get("seats_covered")
            price_alloc = price_full * (self.headcount_t / float(seats)) if seats else price_full
        learning_cost = p["learning_hours"] * p["learner_rate"]
        investment = learning_cost + (price_alloc or 0.0)
        ret = hours_saved * p["loaded_rate"]
        roi = (ret - investment) / investment * 100.0 if investment > 0 else None
        return {
            "price_full_prorated": price_full, "price_allocated": price_alloc,
            "learning_cost": learning_cost, "investment": investment,
            "return": ret, "roi_pct": roi,
            "roi_basis": "includes price" if price_alloc is not None else "excludes price (placeholder not filled)",
        }

    def price_bases(self, p):
        """Price allocated to the group under each pricing basis. Return never changes."""
        price = self.rec.get("price") or {}
        eng = self.engagement
        eup = price.get("eup") or {}
        rate = eup.get("rate_per_engaged_user")
        if eng is None or (p["price_amount"] is None and rate is None):
            return []
        term_days = float(need(price, "period_months")) * 365.25 / 12.0
        frac = days(self.post) / term_days
        share = eng["group"] / eng["plan"]
        out = []
        seats = price.get("seats_covered")
        if p["price_amount"] is not None:
            term = float(p["price_amount"])
            if seats:
                out.append(("named_per_seat", "Named licenses, cost spread over every seat",
                            term * frac * self.headcount_t / float(seats), term / float(seats), None))
            out.append(("named_per_engaged_user", "Named licenses, cost spread over the people who actually learned",
                        term * frac * share, term / eng["plan"], None))
        if rate is not None:
            floor = float(eup.get("committed_minimum") or 0.0)
            usage = float(rate) * eng["plan"]
            term = max(floor, usage)
            note = "committed minimum applies: engagement came in under it" if floor > usage else None
            out.append(("eup", "Engaged user pricing, cost spread over engaged users",
                        term * frac * share, term / eng["plan"], note))
        return out

    def solve(self, p):
        if self.grade == "A":
            return self.solve_a(p)
        if self.grade == "B":
            return self.solve_b(p)
        return self.solve_c(p)

    # ----- run -----

    def run(self):
        p = self.params()
        res = self.solve(p)
        if res is None:
            raise InputError("not enough units to compute hours per unit: a group has no units in a window, or grade B has fewer than 3 pre-period points with units. Widen the window or the scope")

        lh = self.rec["learning_hours"]
        out = {"grade": self.grade, "effort_method": self.method,
               "units_post": res["units_post"],
               "learning_time": {"hours": r(self.learning_hours, 1), "seconds_reported": lh.get("seconds"),
                                 "source": lh.get("source")}}

        # power and status
        mde_log = None
        if self.grade == "A":
            cells = self.cells_a()
            for (g, w), v in cells.items():
                if len(v) < SMALL_CELL:
                    self.warnings.append(f"only {len(v)} {g} units in the {w} window; ranges will be wide")
            mde_log = Z_MDE * self.se_a(cells)
            out["hours_per_unit"] = {f"{g}_{w}": r(v, 3) for (g, w), v in res["hpu"].items()}
            out["counterfactual_hours_per_unit"] = r(res["counterfactual_hpu"], 3)
            out["parallel_trends"] = self.pretrend_a(p)
        elif self.grade == "B":
            sigma2, k_pre, k_post, mx_pre, mx_post, sxx = res["_mde_terms"]
            minimum = int(self.rec.get("min_pre_points", 8))
            if k_pre < minimum:
                raise InputError(f"grade B needs at least {minimum} pre-period points with units, found {k_pre}")
            mde_log = Z_MDE * math.sqrt(sigma2 * (1.0 / k_post + 1.0 / k_pre + (mx_post - mx_pre) ** 2 / sxx))
            out["trend"] = {k: r(v, 4) for k, v in res["trend"].items()}

        if self.grade == "C":
            status = "estimate"
        elif abs(res["effect_log"]) >= mde_log:
            status = "measured"
        else:
            status = "directional"
            self.warnings.append("the change is smaller than this data can reliably detect; read the result as directional")
        out["status"] = status
        if mde_log is not None:
            out["effect_pct_change_per_unit"] = r((1 - math.exp(-res["effect_log"])) * 100, 1)
            out["min_detectable_pct_change_per_unit"] = r((1 - math.exp(-mde_log)) * 100, 1)

        m = self.money(res["hours_saved"], p)

        # range
        draws = int(self.rec.get("draws", 2000))
        dr = Draws(int(self.rec.get("seed", 20261116)))
        sims = self.simulate(p, dr, draws)
        hs_sorted = sorted(sims)
        roi_sorted = sorted(x for x in (self.money(h, p)["roi_pct"] for h in sims) if x is not None)

        out["hours_saved"] = {"point": r(res["hours_saved"], 1), "p10": r(quantile(hs_sorted, 0.10), 1),
                              "p50": r(quantile(hs_sorted, 0.50), 1), "p90": r(quantile(hs_sorted, 0.90), 1)}
        out["capacity_value"] = r(m["return"], 2)
        out["investment"] = {"total": r(m["investment"], 2), "learning_cost": r(m["learning_cost"], 2),
                             "price_allocated": r(m["price_allocated"], 2)}
        out["usage_line"] = {"full_contract_price_prorated": r(m["price_full_prorated"], 2),
                             "note": "Full contract cost for the window, shown once. The headline uses the allocated share."}
        out["roi_pct"] = {"point": r(m["roi_pct"], 1), "p10": r(quantile(roi_sorted, 0.10), 1),
                          "p50": r(quantile(roi_sorted, 0.50), 1), "p90": r(quantile(roi_sorted, 0.90), 1),
                          "basis": m["roi_basis"]}

        bases = self.price_bases(p)
        if bases:
            out["price_bases"] = {
                "note": "Same hours saved and capacity value under every basis. Only the price side changes.",
                "engaged_users": {"group": self.engagement["group"], "plan": self.engagement["plan"],
                                  "source": self.engagement["source"]},
                "bases": [],
            }
            for key, label, alloc, per_eng, note in bases:
                mb = self.money(res["hours_saved"], p, alloc, key)
                rs = sorted(x for x in (self.money(h, p, alloc, key)["roi_pct"] for h in sims) if x is not None)
                row = {"basis": key, "label": label,
                       "price_allocated": r(alloc, 2), "price_per_engaged_user_per_term": r(per_eng, 2),
                       "investment": r(mb["investment"], 2),
                       "roi_pct": {"point": r(mb["roi_pct"], 1), "p10": r(quantile(rs, 0.10), 1),
                                   "p90": r(quantile(rs, 0.90), 1)},
                       "break_even_hours": r(mb["investment"] / p["loaded_rate"], 1) if p["loaded_rate"] else None}
                if note:
                    row["note"] = note
                    self.warnings.append(f"EUP basis: {note}")
                out["price_bases"]["bases"].append(row)

        # break-even: always present
        be_hours = m["investment"] / p["loaded_rate"] if p["loaded_rate"] else None
        out["break_even"] = {
            "hours_saved_needed": r(be_hours, 1),
            "pct_reduction_per_unit_needed": r(be_hours / res["baseline_hours"] * 100, 1) if res.get("baseline_hours") else None,
        }

        out["sensitivity"] = self.sensitivity()
        out["warnings"] = sorted(set(self.warnings))
        return out

    def simulate(self, p, dr, n):
        out = []
        if self.grade == "A":
            cells = self.cells_a()
            for _ in range(n):
                if self.method == "throughput":
                    counts = {k: dr.poisson(len(v)) for k, v in sorted(cells.items())}
                    res = self.solve_a(p, counts=counts)
                else:
                    eff = {k: [v[dr.index(len(v))]["effort"] for _ in v] for k, v in sorted(cells.items())}
                    res = self.solve_a(p, efforts=eff)
                if res:
                    out.append(res["hours_saved"])
        elif self.grade == "B":
            pre_p = periods(self.pre[0], self.pre[1], self.kind)
            post_p = periods(self.post[0], self.post[1], self.kind)
            base = {("pre", i): self.in_span("treated", s) for i, s in enumerate(pre_p)}
            base.update({("post", j): self.in_span("treated", s) for j, s in enumerate(post_p)})
            for _ in range(n):
                if self.method == "throughput":
                    counts = {k: dr.poisson(len(v)) for k, v in sorted(base.items())}
                    res = self.solve_b(p, counts=counts)
                else:
                    eff = {k: ([v[dr.index(len(v))]["effort"] for _ in v] if v else []) for k, v in sorted(base.items())}
                    res = self.solve_b(p, efforts=eff)
                if res:
                    out.append(res["hours_saved"])
        else:
            est = self.rec["estimate"]["hours_saved_per_unit"]
            lo = float(est.get("low", est["likely"]))
            hi = float(est.get("high", est["likely"]))
            for _ in range(n):
                out.append(self.solve_c(p, per_unit=dr.triangular(lo, float(est["likely"]), hi))["hours_saved"])
        return out

    def sensitivity(self):
        base = self.params()
        keys = ["loaded_rate", "learning_hours", "attribution"]
        if base["price_amount"] is not None:
            keys.append("price_amount")
        if self.method == "throughput" and self.grade in ("A", "B"):
            keys += ["share", "std_hours"]
        rows = []
        for k in keys:
            vals = []
            for f in (0.8, 1.2):
                v = base[k] * f
                if k == "attribution":
                    v = min(1.0, v)
                over = {k: v}
                if k == "loaded_rate" and "learner_loaded_rate" not in self.rec:
                    over["learner_rate"] = v
                pp = self.params(**over)
                res = self.solve(pp)
                vals.append(self.money(res["hours_saved"], pp)["roi_pct"] if res else None)
            if None not in vals:
                rows.append({"input": k, "roi_at_minus_20pct": r(vals[0], 1), "roi_at_plus_20pct": r(vals[1], 1),
                             "swing": r(abs(vals[1] - vals[0]), 1)})
        rows.sort(key=lambda x: (-x["swing"], x["input"]))
        return rows


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--record", required=True)
    ap.add_argument("--out")
    args = ap.parse_args(argv)
    try:
        rec, units, input_hash = load(args.record)
        result = Model(rec, units).run()
    except InputError as exc:
        print(f"INPUT ERROR: {exc}", file=sys.stderr)
        return 2
    result = {"script_version": SCRIPT_VERSION, "recipe_version": rec.get("recipe_version"),
              "input_hash": input_hash, "result": result}
    result["output_hash"] = hashlib.sha256(canonical(result).encode()).hexdigest()
    text = json.dumps(result, sort_keys=True, indent=2) + "\n"
    if args.out:
        with open(args.out, "w") as fh:
            fh.write(text)
    sys.stdout.write(text)
    return 0


if __name__ == "__main__":
    sys.exit(main())
