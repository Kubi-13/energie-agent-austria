/* This module unlocks local ciphertext using WebAuthn PRF. It issues no server identity or session. */
(() => {
  "use strict";
  const family = "EAA-PASSKEY-", prefix = family + "1:";
  const maxText = 1200000, maxBytes = maxText * 3, maxId = 1023;
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", {fatal: true});
  const invalid = () => new Error("Der geschützte Haushalt konnte nicht geöffnet werden.");
  const incompatible = () => new Error("Für den Haushalt wird ein Passkey mit PRF-Unterstützung benötigt.");
  const random = size => crypto.getRandomValues(new Uint8Array(size));

  function supported() {
    const host = globalThis.location?.hostname;
    return Boolean(globalThis.isSecureContext && globalThis.top === globalThis &&
      (location.protocol === "https:" || (location.protocol === "http:" && host === "localhost")) &&
      host && !host.includes(":") && !/^[0-9.]+$/.test(host) &&
      globalThis.PublicKeyCredential && globalThis.navigator?.credentials?.create &&
      navigator.credentials.get && globalThis.crypto?.subtle);
  }

  function isEnvelope(value) { return typeof value === "string" && value.startsWith(family); }

  function encode(bytes) {
    // Limit argument count for a full month of interval data.
    let binary = "";
    for (let start = 0; start < bytes.length; start += 8192) {
      binary += String.fromCharCode(...bytes.subarray(start, start + 8192));
    }
    return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
  }

  function decode(value, min, max) {
    if (typeof value !== "string" || value.length > Math.ceil(max * 4 / 3) ||
        !/^[A-Za-z0-9_-]+$/.test(value)) throw invalid();
    const binary = atob(value.replace(/-/g, "+").replace(/_/g, "/"));
    if (binary.length < min || binary.length > max) throw invalid();
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
    if (encode(bytes) !== value) throw invalid();
    return bytes;
  }

  function readEnvelope(value) {
    if (typeof value !== "string" || !value.startsWith(prefix) ||
        value.length > 4 * (maxBytes / 3) + 3000) throw invalid();
    const record = JSON.parse(value.slice(prefix.length));
    if (!record || Object.keys(record).sort().join() !== "cipher,id,iv,salt") throw invalid();
    return {id: decode(record.id, 1, maxId), salt: decode(record.salt, 32, 32),
      iv: decode(record.iv, 12, 12), cipher: decode(record.cipher, 16, maxBytes + 16)};
  }

  function validateProfile(text) {
    if (typeof text !== "string" || text.length === 0 || text.length > maxText) throw invalid();
  }

  function checkSignal(signal) {
    if (signal?.aborted) throw new DOMException("Vorgang beendet.", "AbortError");
  }

  async function checkCredential(credential, challenge, kind) {
    if (credential?.type !== "public-key") throw invalid();
    const id = new Uint8Array(credential.rawId);
    if (!id.length || id.length > maxId || credential.id !== encode(id)) throw invalid();
    const response = credential.response;
    const clientBytes = new Uint8Array(response.clientDataJSON);
    if (!clientBytes.length || clientBytes.length > 16384) throw invalid();
    const client = JSON.parse(decoder.decode(clientBytes));
    if (client.type !== "webauthn." + kind || client.origin !== location.origin ||
        client.challenge !== encode(challenge) || (client.crossOrigin !== undefined && client.crossOrigin !== false)) throw invalid();
    const data = new Uint8Array(kind === "create" ? response.getAuthenticatorData() : response.authenticatorData);
    const rpHash = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(location.hostname)));
    // The local WebAuthn client supplies the RP ID hash and UP/UV flags. The
    // unlock proof is successful AEAD decryption with the authenticator's PRF.
    if (data.length < 37 || (data[32] & 5) !== 5 || !rpHash.every((b, i) => b === data[i])) throw invalid();
    return id;
  }

  async function getKey(id, salt, signal) {
    const challenge = random(32);
    checkSignal(signal);
    const credential = await navigator.credentials.get({signal, publicKey: {
      challenge, timeout: 60000, rpId: location.hostname, userVerification: "required",
      allowCredentials: [{type: "public-key", id}], extensions: {prf: {eval: {first: salt}}}
    }});
    const actualId = await checkCredential(credential, challenge, "get");
    if (encode(actualId) !== encode(id)) throw invalid();
    const prf = credential.getClientExtensionResults()?.prf?.results?.first;
    const bytes = new Uint8Array(prf);
    if (bytes.length !== 32) throw incompatible();
    try {
      const material = await crypto.subtle.importKey("raw", bytes, "HKDF", false, ["deriveKey"]);
      const key = await crypto.subtle.deriveKey({name: "HKDF", hash: "SHA-256", salt,
        info: encoder.encode(prefix + location.origin)}, material, {name: "AES-GCM", length: 256}, false,
        ["encrypt", "decrypt"]);
      checkSignal(signal);
      return key;
    } finally { bytes.fill(0); }
  }

  function binding(id, salt) {
    return encoder.encode(JSON.stringify([prefix, location.origin, encode(id), encode(salt)]));
  }

  function createSession(id, salt, key) {
    const additionalData = binding(id, salt);
    return Object.freeze({
      async seal(text) {
        if (!key) throw invalid();
        validateProfile(text);
        const clear = encoder.encode(text);
        const iv = random(12);
        try {
          const cipher = await crypto.subtle.encrypt({name: "AES-GCM", iv, additionalData}, key, clear);
          if (!key) throw invalid();
          return prefix + JSON.stringify({id: encode(id), salt: encode(salt), iv: encode(iv),
            cipher: encode(new Uint8Array(cipher))});
        } finally { clear.fill(0); }
      },
      close() { key = null; }
    });
  }

  async function enroll(profileText, {signal} = {}) {
    validateProfile(profileText);
    if (!supported()) throw incompatible();
    const challenge = random(32), salt = random(32), handle = random(32);
    checkSignal(signal);
    const credential = await navigator.credentials.create({signal, publicKey: {
      challenge, timeout: 60000, rp: {id: location.hostname, name: "Energie Agent Austria"},
      user: {id: handle, name: "Haushalt " + encode(handle.subarray(0, 6)), displayName: "Lokaler Haushalt"},
      pubKeyCredParams: [{type: "public-key", alg: -7}, {type: "public-key", alg: -257}],
      authenticatorSelection: {residentKey: "required", requireResidentKey: true, userVerification: "required"},
      attestation: "none", extensions: {prf: {}}
    }});
    const id = await checkCredential(credential, challenge, "create");
    if (credential.getClientExtensionResults()?.prf?.enabled !== true) throw incompatible();
    // Prove the new authenticator can evaluate its PRF before the caller replaces any stored profile.
    const key = await getKey(id, salt, signal);
    const session = createSession(id, salt, key);
    try {
      const envelope = await session.seal(profileText);
      checkSignal(signal);
      return {envelope, session};
    } catch (error) { session.close(); throw error; }
  }

  async function unlock(envelope, {signal} = {}) {
    if (!supported()) throw incompatible();
    let record;
    try { record = readEnvelope(envelope); } catch { throw invalid(); }
    const {id, salt, iv, cipher} = record;
    const key = await getKey(id, salt, signal);
    let clear;
    try {
      clear = new Uint8Array(await crypto.subtle.decrypt({name: "AES-GCM", iv,
        additionalData: binding(id, salt)}, key, cipher));
      const profileText = decoder.decode(clear);
      validateProfile(profileText);
      checkSignal(signal);
      return {profileText, session: createSession(id, salt, key)};
    } catch { throw invalid(); }
    finally { clear?.fill(0); }
  }

  globalThis.EnergyPasskeyVault = Object.freeze({supported, isEnvelope, enroll, unlock});
})();
