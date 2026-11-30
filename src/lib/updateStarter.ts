// The starting point for a new investor update. It's the same pre-seed monthly structure the Claude skill in
// .claude/skills/investor-update uses, so a hand-written update and a Claude-written one look alike:
// TL;DR, one-liner, highlights, numbers with changes, product, market, last month's commitments,
// challenges, next month, asks. Email-safe HTML: one column, inline styles, no scripts or external CSS.
// No app imports, so it can be unit-tested with plain Node.

const H2 = "margin:28px 0 8px;font-size:16px;line-height:1.3;color:#191c1a;";
const TD = "padding:8px 12px;border-bottom:1px solid #e4e6e1;";
const MUTED = "color:#6b706c;";

function esc(s: string): string {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const section = (title: string, body: string) => `<h2 style="${H2}">${title}</h2>\n${body}\n`;
const bullets = (items: string[], tag: "ul" | "ol" = "ul") =>
    `<${tag} style="margin:0;padding-left:20px;">\n${items.map((i) => `<li>${i}</li>`).join("\n")}\n</${tag}>`;
const row = (cells: [string, string, string], head = false) =>
    `<tr><td style="${TD}${head ? MUTED : ""}">${cells[0]}</td><td style="${TD}text-align:right;${head ? MUTED : "font-weight:600;"}">${cells[1]}</td><td style="${TD}text-align:right;${head ? MUTED : ""}">${cells[2]}</td></tr>`;

export function starterUpdate(orgName: string, today = new Date()): {subject: string; body_html: string} {
    const month = today.toLocaleString("en-US", {month: "long", year: "numeric"});
    const org = esc(orgName);
    return {
        subject: `${orgName} update · ${month}`,
        body_html: `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>
<body style="margin:0;padding:0;background:#ffffff;">
<div style="max-width:620px;margin:0 auto;padding:24px 20px;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;font-size:15px;line-height:1.6;color:#2b302c;">
<p style="margin:0 0 12px;">Hi {{first_name|there}},</p>
<p style="margin:0 0 16px;"><strong>TL;DR:</strong> The most important thing that happened at ${org} this month, in one sentence.</p>
<p style="margin:0 0 20px;font-size:13px;${MUTED}">${org} builds … (what you do, in one sentence). … (what makes it different, in one sentence).</p>

${section("Highlights", bullets(["2–4 wins this month, framed as outcomes"]))}
${section("Numbers", `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-size:14px;">
${row(["Metric", "Now", "Change"], true)}
${row(["Cash in bank", "$0", "—"])}
${row(["Monthly net burn", "$0", "—"])}
${row(["Runway", "0 months", "—"])}
${row(["Team (full-time)", "0", "—"])}
${row(["Round committed / target", "$0 / $0", "—"])}
</table>`)}
${section("Product &amp; technology", bullets(["<strong>Done:</strong> a milestone you reached", "<strong>On track:</strong> what's in progress", "<strong>Slipped:</strong> what's late, and why"]))}
${section("Market &amp; end users", bullets(["Conversations, demos, trials, LOIs, programs or grants, each with its status"]))}
${section("Last month's commitments", bullets(["✓ Done: …", "↻ Slipped: … (why)", "✕ Dropped: … (why)"]))}
${section("Challenges", bullets(["<strong>What happened:</strong> … What we're doing about it: …"]))}
${section("Next month", bullets(["2–4 concrete commitments you'll report on next time"]))}
${section("How you can help", bullets(["A specific intro you're looking for", "Feedback you'd value, or a role you're hiring for"], "ol"))}
<p style="margin:28px 0 0;">Thank you for your support,</p>
<p style="margin:0;">The ${org} team</p>
<p style="margin:24px 0 0;font-size:13px;${MUTED}">Deck · Website · LinkedIn</p>
</div>
</body>
</html>
`,
    };
}
