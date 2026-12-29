import test from "node:test";
import assert from "node:assert/strict";
import { exportName, lightOnly, toHtml } from "../src/shared/export-page.js";

const text = data => ({ nodeType: 3, data });
const element = (localName, attributes = {}, ...childNodes) => ({ nodeType: 1, localName, childNodes,
  attributes: Object.entries(attributes).map(([name, value]) => ({ name, value })), textContent: childNodes.map(node => node.data ?? "").join("") });

test("a downloaded page is named after what is on it", () => {
  assert.equal(exportName("print-week", { date: "2026-12-29", term: "Fall 2026" }), "uiu-week-2026-12-29");
  assert.equal(exportName("print-routine", { date: "2026-12-29", term: "Fall 2026" }), "uiu-routine-fall-2026");
  assert.equal(exportName("print-exams", { term: "Fall 2026", kind: "midterm" }), "uiu-exams-midterm-fall-2026");
  assert.equal(exportName("print-exams", { term: "Spring 2027", kind: "tentative" }), "uiu-exams-tentative-spring-2027");
  assert.equal(exportName("print-exams", { term: "Fall 2026", kind: "exam" }), "uiu-exams-fall-2026");
  assert.equal(exportName("print-calendar", { term: "Fall 2026" }), "uiu-calendar-fall-2026");
  assert.equal(exportName("print-routine", { term: "" }), "uiu-routine");
});

test("text and attributes are escaped in a downloaded page", () => {
  assert.equal(toHtml(element("p", {}, text(`<script>alert("1")</script> & more`))), `<p>&lt;script&gt;alert("1")&lt;/script&gt; &amp; more</p>`);
  assert.equal(toHtml(element("p", { title: `" onclick="x` }, text("a"))), `<p title="&quot; onclick=&quot;x">a</p>`);
  assert.equal(toHtml(element("div", {}, element("img", { src: "a.svg", alt: "" }), { nodeType: 8, data: "note" }, element("b", {}, text("Room")))), `<div><img src="a.svg" alt="" /><b>Room</b></div>`);
});

test("styles stay as they are in a file, are escaped in a picture, and cannot end early", () => {
  const style = element("style", {}, text(".a > .b { color: red; }"));
  assert.equal(toHtml(style), "<style>.a > .b { color: red; }</style>");
  assert.equal(toHtml(style, true), "<style>.a &gt; .b { color: red; }</style>");
  assert.equal(toHtml(element("style", {}, text("a{}</style><script>"))), "<style>a{}><script></style>");
});

test("a downloaded page has the light colors only", () => {
  assert.equal(lightOnly("a { color: light-dark(#111, #eee); }"), "a { color: #111; }");
  assert.equal(lightOnly("--x: light-dark(rgba(0, 0, 0, .1), rgba(255, 255, 255, .2)); --y: light-dark(#fff, var(--z))"), "--x: rgba(0, 0, 0, .1); --y: #fff");
  assert.equal(lightOnly("--a: light-dark(light-dark(red, blue), green)"), "--a: light-dark(red, blue)");
  assert.equal(lightOnly("b { color: red; }"), "b { color: red; }");
});
