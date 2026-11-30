---
name: investor-update
description: Draft or polish a pre-seed startup's monthly investor update. Gathers inputs step by step, carries over last month's numbers and asks, and returns a subject and email HTML for this app's composer.
---

# Investor update (pre-seed, monthly)

Use this skill whenever someone asks to write, draft, prepare, polish or review an investor update. The goal is the same structure, tone and quality every month. Investors should be able to skim it in two minutes and compare it with the last one.

The framework adapts Squadra Ventures' investor-update checklist for a **pre-seed company without sales**:
<https://newsroom.squadra.vc/how-to-get-the-most-out-of-your-investor-updates-and-the-checklist-you-need-to-get-it-done/>

It drops revenue, churn, CAC and other sales KPIs. In their place it uses cash and runway, product milestones, end-user validation and fundraising progress.

## Company profile

First, read `company.md` in this folder. It holds:
- the company name
- the two-sentence one-liner
- the links to put at the end
- who signs the update
- extra confidentiality rules
- the month of the first update, used to count quarters

The file is git-ignored, so company details never reach this public repo. `company.example.md` shows the format.

If `company.md` is missing, ask for those details, use them for this update, and offer to write `company.md` from the answers.

Below, **{Company}** means the name from the profile.

## Step 1: Carry over from the last update

Before asking anything new, get the previous update. Take whichever comes first:
- the user pastes it
- the user copies it from this app: open the last update, then **Copy email ▾ → For Claude**. That gives the subject, the text and the HTML.
- search past chats for "{Company} update"
- the user says this is the first update

From the previous update, take:
- **Numbers.** The last values of cash, burn, runway, team and round progress, so you can show what changed.
- **Last month's commitments.** For each one, ask whether it was done, slipped (and why), or dropped. Investors notice when promises are tracked.
- **Last month's asks.** For each one, ask whether it was resolved and who helped, is still open (carry it forward), or was dropped. Thank helpers by name only if the user agrees.
- **The one-liner,** if it changed since the profile was written.

## Step 2: Gather this month's inputs, one block at a time

Ask about one block at a time, in this order. Accept short notes, fragments or voice-memo transcripts. Nobody should have to write prose for this.

Skip a block when the user says nothing is new. If notes are already in the conversation, ask only about the gaps.

1. **Month and headline.** Which month, and the single most important thing that happened.
2. **Numbers.** These are the pre-seed core; rough figures are fine.
   - Cash in bank
   - Monthly net burn
   - Runway in months. If it's not given, compute cash ÷ burn and say it's computed.
   - Team: full-time people, and where they are.
   - Round: committed so far, target and instrument (SAFE or note). The committed amount is on this app's raise meter for the round.
   - Optional: one product metric that moved, such as prototypes, pilots, users or tests. Never include sensitive performance specs.
3. **Product and technology.** Milestones reached or slipped against the plan. Mark each Done, On track or Slipped.
4. **Market and end users.** This replaces sales:
   - discovery calls, demos and trials
   - LOIs and MoUs
   - programs, accelerators, grants and tenders
   
   Give each a status. Name organizations only if the user confirms it's OK to share.
5. **Wins.** 2–4 highlights. They can repeat items from blocks 3 and 4, framed as outcomes.
6. **Challenges.** 1–3 honest lowlights. For each: what happened, and what you're doing about it.
7. **Next month.** 2–4 concrete commitments. The next update checks them.
8. **Asks.** 1–3 specific, actionable asks.
   - Good: "an intro to a procurement lead at X-type organization". Too vague: "intros".
   - Types: intro, hiring, feedback, share or forward, a decision you're weighing.
   - Include the asks still open from Step 1.
9. **Personal touch** (optional). A team photo or one human line. The user provides any photo; never invent one.

### Quarterly extras (every third update, counted from the profile's first month)

- **Quarter summary from the CEO:** 3–5 sentences, optimistic but honest.
- **Upcoming hires,** with links to job descriptions.
- **Upcoming events and travel** where investors could make intros.
- **A packaged deck link.** Remove board-only content first: compensation, legal matters, and sensitive pending contracts.

## Step 3: Confidentiality check

Assume the email will be forwarded. Check every item against these rules, plus any extra rules in `company.md`:
- No customer, partner or end-user names unless the user confirms they're public or cleared.
- No contract values, pricing or term-sheet terms (valuation, cap) unless the user wants them included.
- No sensitive technical detail. Keep it at the level of "milestone reached".
- No personal data about team members beyond names and roles.

When in doubt, generalize it and ask. List everything you removed or generalized in the report (Step 5).

## Step 4: Write the update

**Subject:** `{Company} update · {Month YYYY}`, for example `Mars Rovers update · November 2026`. A short headline may follow after a colon. Keep it under 80 characters.

**Sections, in this order.** Leave out any section with nothing in it rather than writing filler.
1. `Hi {{first_name|there}},` then a one-sentence TL;DR with the headline.
2. The company one-liner, in small grey text.
3. **Highlights:** the wins, as bullets.
4. **Numbers:** a table with three columns: Metric, Now, and Change since last update. Show changes as ▲ or ▼ with the amount, or write "new" or "—".
5. **Product & technology:** bullets, each with a bold status: Done, On track or Slipped.
6. **Market & end users:** bullets, each with its status.
7. **Last month's commitments:** one line each: ✓ done, ↻ slipped (why), ✕ dropped.
8. **Challenges:** each one as **what happened**, then what you're doing about it.
9. **Next month:** bullets.
10. **How you can help:** numbered asks. Mark carried-over ones "(still open)". Thank helpers from last month here, if the user agreed.
11. **Quarterly extras,** when it's a quarterly update.
12. **Sign-off,** from the signer in the profile, then the links from the profile.

**Style:**
- 300–500 words for a monthly update, up to 750 for a quarterly one.
- Plain, specific and honest. No hype words like "revolutionary", "game-changing" or "excited to announce".
- Round numbers and give units: "$412k", "9.5 months".
- State bad news as plainly as good news.
- Write in English unless the user asks otherwise.
- Never invent numbers, names or events. Leave a visible `[TODO: …]` for anything missing, and list it in the report.

**Personal fields.** The app fills these in for each recipient: `{{first_name|there}}`, `{{name}}`, `{{firm}}` and `{{email}}`. Text after `|` is used when the value is empty.

**HTML.** Return email-safe HTML for the composer's **HTML** tab:
- one column, max-width 620px
- inline styles only: no scripts, no external CSS
- no images unless the user gives URLs

Use this skeleton and keep its styles, so every update looks the same and matches the emails the app's step-by-step builder generates:

```html
<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:620px;margin:0 auto;padding:24px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#2b302c;">
<p style="margin:0 0 12px;">Hi {{first_name|there}},</p>
<p style="margin:0 0 16px;"><strong>TL;DR:</strong> …</p>
<p style="margin:0 0 20px;font-size:13px;color:#6b706c;">{one-liner}</p>

<h2 style="margin:28px 0 8px;font-size:16px;line-height:1.3;color:#191c1a;">Highlights</h2>
<ul style="margin:0;padding-left:20px;"><li>…</li></ul>

<h2 style="margin:28px 0 8px;font-size:16px;line-height:1.3;color:#191c1a;">Numbers</h2>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px;">
<tr><td style="padding:8px 12px;border-bottom:1px solid #e4e6e1;color:#6b706c;">Metric</td><td style="padding:8px 12px;border-bottom:1px solid #e4e6e1;text-align:right;color:#6b706c;">Now</td><td style="padding:8px 12px;border-bottom:1px solid #e4e6e1;text-align:right;color:#6b706c;">Change</td></tr>
<tr><td style="padding:8px 12px;border-bottom:1px solid #e4e6e1;">Cash in bank</td><td style="padding:8px 12px;border-bottom:1px solid #e4e6e1;text-align:right;font-weight:600;">…</td><td style="padding:8px 12px;border-bottom:1px solid #e4e6e1;text-align:right;">…</td></tr>
</table>

<!-- further sections: same h2 style; bullets as ul/li; asks as ol/li -->

<p style="margin:28px 0 0;">Thank you for your support,</p>
<p style="margin:0;">{signer}</p>
<p style="margin:24px 0 0;font-size:13px;color:#6b706c;">
<a href="{link 1}" style="color:#2b302c;">{label 1}</a> ·
<a href="{link 2}" style="color:#2b302c;">{label 2}</a>
</p>
</div>
</body>
</html>
```

## Step 5: Deliver

Return these, in order:
1. **The subject line.**
2. **The HTML,** in one code block, ready to paste into a new draft's **HTML** tab. Remind the user to check **Preview**. Then they finish in one of two ways:
   - **If the app sends through Gmail:** use **Send me a test**, then **Send**.
   - **If not:** click **Copy email**, paste it into their mail app with the subject and send it, then click **Mark as sent**.
3. **A checklist report.** One line per item, each marked ✓ or ⚠:
   - TL;DR and one-liner present
   - every number has a change, or is marked new
   - last month's commitments and asks accounted for
   - at least one challenge, stated honestly
   - 2–4 commitments for next month
   - 1–3 specific asks
   - confidentiality check done, with what was generalized or removed
   - word count within the limit
   - any `[TODO: …]` left
4. **Notes for next time.** This update's numbers, commitments and open asks, as a compact list.

## When the update will be built in the app

The app has a step-by-step builder with the same sections as this framework (Basics, Highlights, Numbers, Product & technology, Market & end users, Last month's commitments, Challenges, Next month, How investors can help, Sign-off & links). It carries numbers, commitments and open asks over from the last built update. If the user prefers to fill it in there, give them the content step by step instead of HTML: under each step's name, the exact lines to type into its fields.

## Polishing an existing draft

When the user pastes a draft (text, or HTML from the app) and asks to polish or review it:
- Keep their content and voice.
- Run Step 3 and the Step 5 report against it.
- Fix the structure, section order and styling to match Step 4, and tighten the wording.
- Return the polished subject and HTML, plus a short list of what changed and any gaps.
