/* Synthetic provider -> real Python service -> real local JS analysis.
 * No provider connection, browser profile, device or actual credential is used.
 */
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {spawnSync} = require("node:child_process");

const root = path.resolve(__dirname, "..");
const python = process.env.EAA_TEST_PYTHON || (process.platform === "win32" ? "python" : "python3");
const script = String.raw`
import copy, json, sys
from datetime import datetime, timezone
sys.dont_write_bytecode = True
sys.path.insert(0, sys.argv[1])
network_attempts = []
def block_network(event, args):
    if event in ('socket.connect', 'socket.getaddrinfo', 'socket.sendto', 'socket.sendmsg'):
        network_attempts.append(event)
        raise AssertionError('Network forbidden in synthetic service flow')
sys.addaudithook(block_network)
from wienernetze import WienerNetzeClient, WienerNetzeService, WienerNetzeError, TOKEN_HOST, TOKEN_PATH, API_HOST, API_PATH, previous_day
now = datetime.fromisoformat(sys.argv[2]).timestamp()
mode = sys.argv[3]
meter, other = 'AT' + '0' * 31, 'AT' + '1' * 31
credentials = dict(clientId='SYNTHETIC-CLIENT', clientSecret='SYNTHETIC-SECRET', apiKey='SYNTHETIC-KEY')
calls = []
def packet(instant, *, reference=False):
    date, start, end = previous_day(instant)
    rows = [dict(zeitVon=datetime.fromtimestamp(begin / 1000, timezone.utc).isoformat(),
                 zeitBis=datetime.fromtimestamp((begin + 900000) / 1000, timezone.utc).isoformat(),
                 messwert=200 if reference else 250, qualitaet='VAL')
            for begin in range(start, end, 900000)]
    if not reference:
        if mode == 'partial': rows[0]['messwert'] = None
        if mode in ('partial', 'estimated'): rows[1]['qualitaet'] = 'EST'
    return dict(zaehlpunkt=meter, zaehlwerke=[dict(obisCode='1-1:1.9.0', einheit='WH', messwerte=rows)])
def transport(host, resource, **options):
    calls.append((host, resource, options.get('method', 'GET')))
    if host == TOKEN_HOST:
        assert resource == TOKEN_PATH and options['method'] == 'POST'
        return dict(access_token='SYNTHETIC-TOKEN', expires_in=300)
    assert host == API_HOST and options.get('method', 'GET') == 'GET'
    if resource == API_PATH + 'zaehlpunkte?resultType=ALL':
        return {'$rootArray': [dict(zaehlpunktnummer=identifier,
                   verbrauchsstelle={'strasse': 'SYNTHETIC-PRIVATE-ADDRESS'},
                   geraet={'geraetenummer': 'SYNTHETIC-PRIVATE-DEVICE'}) for identifier in (meter, other)]}
    assert resource.startswith(API_PATH + 'zaehlpunkte/' + meter + '/messwerte?')
    return copy.deepcopy(packet(now))
client = WienerNetzeClient(credentials, transport=transport, clock=lambda: now)
service = WienerNetzeService(client_factory=lambda ignored: client, clock=lambda: now)
state, session = service.action('connect', credentials)
assert state['connected'] and state['selectedMeterId'] is None
assert all(set(point) == {'id', 'label'} for point in state['meters'])
try: service.action('sync', {}, session)
except WienerNetzeError as error: assert error.code == 'select-meter'
else: raise AssertionError('Read before meter selection')
service.action('select', {'meterId': meter}, session)
state, _ = service.action('sync', {}, session)
assert state['selectedMeterId'] == meter and state['day'] is not None
date, begin, end = previous_day(now - 7 * 86400)
from wienernetze import normalize_day
reference = normalize_day(packet(now - 7 * 86400, reference=True), meter, date.isoformat(), begin, end)
result = dict(day=state['day'], referenceDay=reference)
service.action('disconnect', {}, session)
assert not service.status()['connected'] and client.credentials == {} and client.token is None
try: service.action('session', {}, session)
except WienerNetzeError as error: assert error.code == 'session-required'
else: raise AssertionError('Disconnected session was accepted')
assert len(calls) == 3 and not network_attempts
result.update(fakeTransportCalls=len(calls), networkAttempts=len(network_attempts), disconnected=True)
serialized = json.dumps(result)
assert all(marker not in serialized for marker in ('SYNTHETIC-', meter, other, 'clientSecret', 'apiKey', 'access_token'))
print(serialized)
`;

function flow(instant, mode = "complete") {
  const child = spawnSync(python, ["-B", "-c", script, root, instant, mode], {
    cwd: root, encoding: "utf8", timeout: 10000, maxBuffer: 512 * 1024,
    env: {...process.env, PYTHONDONTWRITEBYTECODE: "1"}
  });
  assert.ifError(child.error);
  assert.equal(child.status, 0, child.stderr);
  const result = JSON.parse(child.stdout);
  let forbiddenCalls = 0;
  const forbidden = () => {forbiddenCalls++; throw Error("No network or profile access in this test");};
  const context = vm.createContext({fetch: forbidden, XMLHttpRequest: forbidden, WebSocket: forbidden,
    localStorage: {getItem: forbidden, setItem: forbidden}, indexedDB: {open: forbidden}});
  for (const name of ["day-analysis", "agent-port"]) {
    vm.runInContext(fs.readFileSync(path.join(root, "dist/modules", name + ".js"), "utf8"), context);
  }
  return {...result, api: context.EnergyAgentPort, forbiddenCalls: () => forbiddenCalls};
}

for (const [instant, count, comparison] of [
  ["2026-12-05T12:00:00+00:00", 96, "available"],
  ["2026-03-30T12:00:00+00:00", 92, "different-duration"],
  ["2026-10-26T12:00:00+00:00", 100, "different-duration"]
]) {
  test(`canonical meter selection reaches the local agent with ${count} Vienna intervals`, () => {
    const f = flow(instant);
    const report = f.api.local(f.day, {referenceDay: f.referenceDay, priceCt: 25});
    assert.equal(report.expectedIntervals, count);
    assert.equal(report.receivedIntervals, count);
    assert.equal(report.complete, true);
    assert.equal(report.totalKwh, count * 0.25);
    assert.equal(report.estimatedCostEur, count * 0.25 * 0.25);
    assert.equal(report.comparison.status, comparison);
    if (comparison === "available") assert.ok(Math.abs(report.comparison.percentageChange - 25) < 1e-8);
    assert.ok(report.insights.length > 0);
    assert.equal(f.api.local(f.day, {enabled: false}).insights.length, 0);
    assert.equal(f.api.createExternal().available, false);
    assert.equal(f.fakeTransportCalls, 3);
    assert.equal(f.networkAttempts, 0);
    assert.equal(f.forbiddenCalls(), 0);
    assert.equal(f.disconnected, true);
  });
}

for (const [mode, missing, status] of [["partial", 1, "incomplete"], ["estimated", 0, "unknown-quality"]]) {
  test(`${mode} provider values stay provisional in the local agent`, () => {
    const f = flow("2026-12-05T12:00:00+00:00", mode);
    const report = f.api.local(f.day, {referenceDay: f.referenceDay});
    assert.equal(report.missingIntervals, missing);
    assert.equal(report.complete, missing === 0);
    assert.equal(report.comparison.status, status);
    assert.ok(report.insights.some(item => item.title === "Qualität prüfen"));
    if (missing) assert.equal(report.slots[0].kwh, null);
    assert.equal(f.networkAttempts, 0);
    assert.equal(f.forbiddenCalls(), 0);
  });
}

test("the optional agent receives only three summary fields after explicit confirmation", async () => {
  const f = flow("2026-12-05T12:00:00+00:00");
  let calls = 0, payload;
  const extra = f.api.createExternal(async value => {calls++; payload = value; return {insights: []};});
  f.api.local(f.day, {priceCt: 30});
  assert.equal(calls, 0);
  await assert.rejects(extra.analyze(f.day));
  assert.equal(calls, 0);
  await extra.analyze(f.day, {confirmed: true});
  assert.equal(calls, 1);
  assert.deepEqual(Object.keys(payload).sort(), ["expectedIntervals", "receivedIntervals", "totalKwh"]);
  assert.equal(payload.totalKwh, 24);
  assert.equal(f.networkAttempts, 0);
  assert.equal(f.forbiddenCalls(), 0);
});
