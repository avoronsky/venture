import {test} from "node:test";
import assert from "node:assert/strict";
import {emailFragment, forClaude} from "./updateCopy.ts";

test("emailFragment keeps what's inside body", () => {
    const html = `<!DOCTYPE html><html><head><style>p{}</style></head><body style="margin:0"><div style="max-width:620px"><p>Hi</p></div></body></html>`;
    assert.equal(emailFragment(html), `<div style="max-width:620px"><p>Hi</p></div>`);
    assert.equal(emailFragment("<p>Just a fragment</p>"), "<p>Just a fragment</p>");
    assert.equal(emailFragment("<html><head><title>x</title></head><p>No body tag</p></html>"), "<p>No body tag</p>");
});

test("forClaude has the subject, readable text and the HTML", () => {
    const out = forClaude({subject: "Mars update · October 2026", html: "<p>Cash: <b>$1M</b></p>", sentAt: "2026-10-31T10:00:00Z", listName: "Current investors"});
    assert.match(out, /sent October 31, 2026, to Current investors/);
    assert.match(out, /Subject: Mars update · October 2026/);
    assert.match(out, /Cash: \$1M/);
    assert.match(out, /```html\n<p>Cash: <b>\$1M<\/b><\/p>\n```/);
    assert.match(forClaude({subject: "S", html: "<p>x</p>"}), /not sent yet/);
});
