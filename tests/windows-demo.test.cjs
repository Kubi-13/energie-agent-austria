const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const demoDir = path.join(__dirname, "../windows/demo");
const html = fs.readFileSync(path.join(demoDir, "index.html"), "utf8");
const scripts = [...html.matchAll(/<script defer src="([^"]+)"><\/script>/g)].map(match => match[1]);

test("the installed sample loads a fixed set of local assets and has no account or data entry points", () => {
  const resources = [...html.matchAll(/\b(?:src|href)\s*=\s*"([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(resources, ["demo.css", "../../dist/modules/day-analysis.js", "../../dist/modules/agent-port.js", "demo.js"]);
  const policy = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.deepEqual(policy.split(";").map(value => value.trim()).sort(), [
    "default-src 'none'", "script-src file:", "style-src file:", "connect-src 'none'",
    "base-uri 'none'", "form-action 'none'", "object-src 'none'",
  ].sort());
  assert.doesNotMatch(html, /<(?:a|form|input|textarea|iframe|object|embed)\b/i);
});

test("the installed scripts display a complete sample day and agent hints with only DOM access", () => {
  function node(tag) {
    return {
      tag, children: [], attributes: {},
      append(...items) { this.children.push(...items); },
      setAttribute(key, value) { this.attributes[key] = value; }
    };
  }
  const ids = new Map([...html.matchAll(/<(\w+)\b[^>]*\bid="([^"]+)"[^>]*>/g)]
    .map(match => [match[2], Object.assign(node(match[1]), { hidden: /\bhidden\b/.test(match[0]) })]));
  const document = { getElementById: id => ids.get(id), createElement: node, createElementNS: (_, tag) => node(tag) };
  const context = vm.createContext({ document });
  assert.equal(ids.get("demo-results").hidden, true);
  for (const script of scripts) vm.runInContext(fs.readFileSync(path.join(demoDir, script), "utf8"), context);
  assert.equal(ids.get("demo-results").hidden, false);
  assert.equal(ids.get("demo-status").hidden, true);
  assert.match(ids.get("demo-day").textContent, /1\. Dezember 2026/);
  const bars = ids.get("demo-chart").children.filter(child => child.tag === "rect");
  assert.equal(bars.length, 96);
  assert.ok(bars.every(bar => bar.attributes.height > 0 && bar.children[0].tag === "title"));
  const rows = ids.get("demo-rows").children;
  assert.equal(rows.length, 96);
  assert.equal(rows[0].children[0].textContent, "00:00");
  assert.equal(rows.at(-1).children[0].textContent, "23:45");
  assert.equal(ids.get("demo-total").textContent, "7,56 kWh");
  assert.equal(ids.get("demo-tips").children.length, 4);
  const firstHint = ids.get("demo-tips").children[0].children[1].textContent;
  assert.match(firstHint, /Der Verbrauch im Beispielhaushalt beträgt 7,56 kWh\./);
});
