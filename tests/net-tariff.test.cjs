const test = require("node:test");
const assert = require("node:assert/strict");
require("../dist/modules/net-tariff.js");

test("the verified reference rate depends on net area and the date window", () => {
  const {lookup} = globalThis.EnergyNetTariff;
  assert.deepEqual(lookup("wien", "2026-04-01"), {
    area:"Wien", validFrom:"2026-04-01", validThrough:"2026-12-31",
    source:"SNE-V 2018 § 5, BGBl. II Nr. 305/2025", baseEurosPerYear:54, workCt:6.98, summerCt:5.58
  });
  assert.equal(lookup("niederoesterreich", "2026-09-30").summerCt, 7.03);
  assert.equal(lookup("graz", "2026-10-01").summerCt, null);
  assert.equal(lookup("graz", "2026-12-31").workCt, 5.17);
  for (const [area, date] of [
    ["unknown", "2026-07-01"], ["wien", "2026-03-31"], ["wien", "2027-01-01"], ["wien", "2026-04-31"]
  ]) assert.equal(lookup(area,date), null);
});
