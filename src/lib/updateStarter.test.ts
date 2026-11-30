import {test} from "node:test";
import assert from "node:assert/strict";
import {starterUpdate} from "./updateStarter.ts";
import {htmlToText} from "./mime.ts";

test("starter update uses the pre-seed monthly structure in order", () => {
    const {subject, body_html} = starterUpdate("Mars <Rovers>", new Date(2026, 10, 30));
    assert.equal(subject, "Mars <Rovers> update · November 2026");
    assert.ok(body_html.includes("Mars &lt;Rovers&gt;"), "company name is escaped in HTML");
    const text = htmlToText(body_html);
    const order = ["TL;DR", "Highlights", "Numbers", "Product & technology", "Market & end users",
        "Last month's commitments", "Challenges", "Next month", "How you can help"];
    let at = -1;
    for (const heading of order) {
        const i = text.indexOf(heading);
        assert.ok(i > at, `${heading} comes after the previous section`);
        at = i;
    }
    assert.match(body_html, /\{\{first_name\|there\}\}/);
    assert.doesNotMatch(body_html, /<script/i);
});
