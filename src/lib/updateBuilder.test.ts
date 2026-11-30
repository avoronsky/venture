import {test} from "node:test";
import assert from "node:assert/strict";
import {carryOver, emptyBuilder, metricChange, missingItems, parseAmount, readBuilder, renderBuilder, stepState, suggestedRunway} from "./updateBuilder.ts";
import {htmlToText} from "./mime.ts";

test("parseAmount reads money, units and scales", () => {
    assert.deepEqual(parseAmount("$1.24M"), {value: 1_240_000, prefix: "$", suffix: ""});
    assert.deepEqual(parseAmount("€86k"), {value: 86_000, prefix: "€", suffix: ""});
    assert.deepEqual(parseAmount("14 months"), {value: 14, prefix: "", suffix: "months"});
    assert.deepEqual(parseAmount("1,200"), {value: 1200, prefix: "", suffix: ""});
    assert.equal(parseAmount("$0 / $500k"), null);
    assert.equal(parseAmount("about a dozen"), null);
});

test("metricChange works out the change, or uses what was written", () => {
    assert.equal(metricChange({now: "$1.1M", previous: "$1.24M", change: ""}), "▼ $140k");
    assert.equal(metricChange({now: "14 months", previous: "12 months", change: ""}), "▲ 2 months");
    assert.equal(metricChange({now: "12", previous: "12", change: ""}), "—");
    assert.equal(metricChange({now: "$40k", previous: "", change: ""}), "new");
    assert.equal(metricChange({now: "$400k / $1.5M", previous: "$250k / $1.5M", change: ""}), "");
    assert.equal(metricChange({now: "$400k / $1.5M", previous: "x", change: "▲ $150k committed"}), "▲ $150k committed");
    assert.equal(metricChange({now: "", previous: "$1M", change: ""}), "");
});

test("suggestedRunway divides cash by burn", () => {
    const b = emptyBuilder();
    b.metrics[0].now = "$1.2M";
    b.metrics[1].now = "$80k";
    assert.equal(suggestedRunway(b.metrics), "15 months");
    b.metrics[1].now = "$150k";
    assert.equal(suggestedRunway(b.metrics), "8 months");
    b.metrics[1].now = "€150k";
    assert.equal(suggestedRunway(b.metrics), null);
});

test("renderBuilder writes the sections in order, escapes text and skips empty sections", () => {
    const b = emptyBuilder(new Date(2026, 10, 1));
    b.headline = "First release <test> passed";
    b.oneLiner = "Mars Rovers builds rovers.";
    b.highlights = [{id: "1", text: "Win one"}, {id: "2", text: ""}];
    b.metrics[0].now = "$1M";
    b.metrics[0].previous = "$1.2M";
    b.product = [{id: "p", status: "slipped", text: "Nav stack"}];
    b.asks = [{id: "a", text: "Intro to X", carried: true, resolved: false, thanks: ""}, {id: "b", text: "Old", carried: true, resolved: true, thanks: "to Ann for the intro to Y"}];
    b.links = [{id: "l", label: "Deck", url: "example.com/deck"}];
    const html = renderBuilder(b, "Mars Rovers");
    const text = htmlToText(html);
    assert.ok(html.includes("First release &lt;test&gt; passed"));
    assert.ok(html.includes("{{first_name|there}}"));
    assert.ok(html.includes('href="https://example.com/deck"'));
    assert.match(text, /Highlights\n\n• Win one\n\nNumbers/);
    assert.match(text, /Cash in bank \$1M ▼ \$200k/);
    assert.match(text, /Slipped: Nav stack/);
    assert.match(text, /Intro to X \(still open\)/);
    assert.match(text, /Thank you to Ann for the intro to Y\./);
    assert.doesNotMatch(text, /Challenges|Next month|Market/);
    assert.match(text, /The Mars Rovers team/);
});

test("carryOver keeps what's still true and starts this month's parts empty", () => {
    const prev = emptyBuilder(new Date(2026, 9, 1));
    prev.oneLiner = "We build rovers.";
    prev.headline = "October headline";
    prev.highlights = [{id: "h", text: "Old win"}];
    prev.metrics[0].now = "$1.2M";
    prev.next = [{id: "n1", text: "Ship v2"}, {id: "n2", text: " "}];
    prev.asks = [{id: "a1", text: "Open ask", carried: false, resolved: false, thanks: ""}, {id: "a2", text: "Done ask", carried: false, resolved: true, thanks: ""}];
    prev.market = [{id: "m", status: "Trial", text: "Agency A"}];
    prev.signer = "Alex";
    prev.polished = true;
    const next = carryOver(prev, new Date(2026, 10, 15));
    assert.equal(next.month, "November 2026");
    assert.equal(next.oneLiner, "We build rovers.");
    assert.equal(next.headline, "");
    assert.deepEqual(next.highlights, []);
    assert.equal(next.metrics[0].previous, "$1.2M");
    assert.equal(next.metrics[0].now, "");
    assert.deepEqual(next.commitments.map((c) => [c.text, c.status]), [["Ship v2", ""]]);
    assert.deepEqual(next.asks.map((a) => [a.text, a.carried]), [["Open ask", true]]);
    assert.equal(next.market[0].text, "Agency A");
    assert.equal(next.signer, "Alex");
    assert.equal(next.polished, false);
});

test("readBuilder accepts stored data and rejects anything else", () => {
    assert.equal(readBuilder(null), null);
    assert.equal(readBuilder({version: 2}), null);
    const b = readBuilder({version: 1, headline: "x"});
    assert.equal(b?.headline, "x");
    assert.equal(b?.metrics.length, 5);
});

test("step states and missing items guide the user", () => {
    const b = emptyBuilder();
    assert.equal(stepState(b, "highlights"), "empty");
    assert.equal(stepState(b, "market"), "optional");
    b.highlights = [{id: "1", text: "a"}];
    assert.equal(stepState(b, "highlights"), "partial");
    b.highlights.push({id: "2", text: "b"});
    assert.equal(stepState(b, "highlights"), "done");
    b.commitments = [{id: "c", text: "x", status: "", note: ""}];
    assert.equal(stepState(b, "commitments"), "partial");
    const missing = missingItems(b).join(" ");
    assert.match(missing, /No TL;DR/);
    assert.match(missing, /1 of last month's commitments not marked/);
    assert.match(missing, /No asks/);
});
