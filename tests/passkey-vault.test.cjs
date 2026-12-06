const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "../dist/modules/passkey-vault.js"), "utf8");
const profile = JSON.stringify({household: "Musterhaushalt", priceCt: 25.25});

function testBrowser({address = "https://energie.example", embedded = false, credentialOptions = {}} = {}) {
  const calls = [];
  const secret = crypto.randomBytes(32);
  const id = crypto.randomBytes(32);
  const location = new URL(address);
  const browser = {TextEncoder, TextDecoder, URL, DOMException, crypto: crypto.webcrypto, atob, btoa,
    isSecureContext: true, location, PublicKeyCredential: class {}, navigator: {credentials: {}}};
  vm.createContext(browser);
  vm.runInContext(embedded ? "globalThis.top = {}" : "globalThis.top = globalThis", browser);

  async function ceremony({publicKey}, kind) {
    calls.push({kind, publicKey});
    const options = credentialOptions;
    const client = {
      type: "webauthn." + kind, origin: options.origin ?? location.origin,
      crossOrigin: options.crossOrigin ?? false,
      challenge: options.challenge ?? Buffer.from(publicKey.challenge).toString("base64url")
    };
    const auth = Buffer.alloc(37);
    crypto.createHash("sha256").update(options.rpId ?? location.hostname).digest().copy(auth);
    auth[32] = options[kind + "Flags"] ?? 5;
    const credentialId = kind === "get" && options.wrongId ? crypto.randomBytes(32) : id;
    const result = kind === "create" ? {enabled: options.enabled ?? true} : {};
    if (kind === "get" && !options.noResult) {
      const salt = publicKey.extensions.prf.eval.first;
      result.results = {first: crypto.createHmac("sha256", options.otherKey ? "other fixture key" : secret)
        .update(salt).digest().subarray(0, options.prfSize ?? 32)};
    }
    options.afterResponse?.(kind);
    return {type: "public-key", id: credentialId.toString("base64url"), rawId: credentialId,
      response: {clientDataJSON: Buffer.from(JSON.stringify(client)), authenticatorData: auth, getAuthenticatorData: () => auth},
      getClientExtensionResults: () => ({prf: result})};
  }
  browser.navigator.credentials.create = args => ceremony(args, "create");
  browser.navigator.credentials.get = args => ceremony(args, "get");
  vm.runInContext(source, browser);
  return {api: browser.EnergyPasskeyVault, browser, calls};
}

test("a UV-verified discoverable credential protects the entire profile; reload, reseal and lock", async () => {
  const {api, calls} = testBrowser();
  assert.equal(api.supported(), true);
  const first = await api.enroll(profile);
  assert.equal(api.isEnvelope(first.envelope), true);
  assert.ok(!first.envelope.includes("Musterhaushalt") && !first.envelope.includes("25.25"));
  assert.deepEqual(calls.map(call => call.kind), ["create", "get"]);
  assert.equal(calls[0].publicKey.authenticatorSelection.userVerification, "required");
  assert.equal(calls[0].publicKey.authenticatorSelection.residentKey, "required");
  assert.equal(calls[0].publicKey.attestation, "none");
  assert.equal(calls[1].publicKey.userVerification, "required");
  assert.equal(calls[1].publicKey.rpId, "energie.example");
  assert.equal(calls[1].publicKey.allowCredentials.length, 1);
  first.session.close();
  await assert.rejects(first.session.seal(profile));
  const result = await api.unlock(first.envelope);
  assert.equal(result.profileText, profile);
  const saved = await result.session.seal("null");
  const savedAgain = await result.session.seal("null");
  assert.notEqual(saved, savedAgain);
  assert.equal((await api.unlock(saved)).profileText, "null");
  assert.equal(new Set(calls.map(call => Buffer.from(call.publicKey.challenge).toString("hex"))).size, calls.length);
});

test("insecure, numeric and framed origins do not invoke the authenticator", async () => {
  for (const options of [{address:"http://example.test"}, {address:"file:///day.html"},
    {address:"https://127.0.0.1"}, {address:"https://[::1]"}, {embedded:true}]) {
    const {api, calls} = testBrowser(options);
    assert.equal(api.supported(), false);
    await assert.rejects(api.enroll(profile));
    assert.deepEqual(calls, []);
  }
  assert.equal(testBrowser({address:"http://localhost:8846"}).api.supported(), true);
});

test("both ceremonies validate origin, challenge, RP, presence and verification before returning a vault", async () => {
  for (const credentialOptions of [{origin:"https://other.invalid"}, {rpId:"other.invalid"},
    {crossOrigin:true}, {challenge:"incorrect"}, {createFlags:1}, {getFlags:1}, {getFlags:4},
    {wrongId:true}, {enabled:false}, {noResult:true}, {prfSize:16}]) {
    await assert.rejects(testBrowser({credentialOptions}).api.enroll(profile));
  }
});

test("malformed envelopes fail before the prompt; changed ciphertext and incorrect PRF never unlock", async () => {
  const credentialOptions = {};
  const {api, calls} = testBrowser({credentialOptions});
  const first = await api.enroll(profile);
  const prefix = "EAA-PASSKEY-1:";
  for (const bad of [null, profile, "EAA-PASSKEY-2:{}", prefix + "{}", prefix + "{", prefix + "null"]) {
    if (typeof bad === "string" && bad.startsWith("EAA-PASSKEY")) assert.ok(api.isEnvelope(bad));
    await assert.rejects(api.unlock(bad));
  }
  assert.equal(calls.length, 2);
  const record = JSON.parse(first.envelope.slice(prefix.length));
  const cipher = Buffer.from(record.cipher, "base64url");
  cipher[0] ^= 128;
  await assert.rejects(api.unlock(prefix + JSON.stringify({...record,cipher:cipher.toString("base64url")})));
  credentialOptions.otherKey = true;
  await assert.rejects(api.unlock(first.envelope));
  credentialOptions.otherKey = false;
  assert.equal((await api.unlock(first.envelope)).profileText, profile);
});

test("pending authentications and encryptions cannot return a usable late session after cancellation", async () => {
  const controller = new AbortController();
  const credentialOptions = {afterResponse: kind => { if (kind === "create") controller.abort(); }};
  const {api, calls} = testBrowser({credentialOptions});
  await assert.rejects(api.enroll(profile, {signal: controller.signal}));
  assert.deepEqual(calls.map(call => call.kind), ["create"]);
  credentialOptions.afterResponse = undefined;
  const {session} = await api.enroll(profile);
  const pending = session.seal("new state");
  session.close();
  await assert.rejects(pending);
});

test("oversized cleartext is rejected before creating a passkey", async () => {
  const {api, calls} = testBrowser();
  await assert.rejects(api.enroll("x".repeat(1200001)));
  assert.equal(calls.length, 0);
});
