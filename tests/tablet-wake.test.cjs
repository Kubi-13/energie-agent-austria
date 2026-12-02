const test = require("node:test");
const assert = require("node:assert/strict");
const {wakeControl} = require("../dist/modules/tablet.js");

test("Verspätete Zusagen nach Sichtwechsel oder Schließen werden freigegeben", async t => {
  const page = new EventTarget();
  page.hidden = false;
  const requests = [];
  const descriptors = ["document", "navigator"].map(key => Object.getOwnPropertyDescriptor(globalThis, key));
  t.after(() => ["document", "navigator"].forEach((key, index) => {
    if (descriptors[index]) Object.defineProperty(globalThis, key, descriptors[index]);
    else delete globalThis[key];
  }));
  Object.defineProperty(globalThis, "document", {value:page, configurable:true});
  Object.defineProperty(globalThis, "navigator", {value:{wakeLock:{request(kind) {
    assert.equal(kind, "screen");
    return new Promise(resolve => requests.push(resolve));
  }}}, configurable:true});
  const button = {setAttribute() {}};
  const stop = wakeControl(button, {});
  assert.equal(requests.length, 0);
  button.onclick();
  page.hidden = true;
  page.dispatchEvent(new Event("visibilitychange"));
  page.hidden = false;
  page.dispatchEvent(new Event("visibilitychange"));
  assert.equal(requests.length, 2);
  const lateLock = () => ({release:t.mock.fn(async () => {}), addEventListener() {}});
  const first = lateLock();
  requests[0](first);
  await Promise.resolve();
  assert.equal(first.release.mock.callCount(), 1);
  stop();
  const second = lateLock();
  requests[1](second);
  await Promise.resolve();
  assert.equal(second.release.mock.callCount(), 1);
  page.dispatchEvent(new Event("visibilitychange"));
  assert.equal(requests.length, 2);
});
