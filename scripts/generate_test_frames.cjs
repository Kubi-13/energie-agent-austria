// Rebuild the public test telegrams using Node's crypto implementation.
// All device IDs, timestamps, counters, registers and key bytes are invented here.
const {createCipheriv} = require("node:crypto");
const {writeFileSync} = require("node:fs");
const {join} = require("node:path");

const bytes = (...values) => Buffer.from(values);
const clock = bytes(0x07, 0xe8, 2, 29, 4, 12, 34, 56, 0, 0xff, 0xc4, 0);
const testKey = Buffer.from("ONLY-A-TEST-KEY!", "ascii");

function octets(value) {
  return Buffer.concat([bytes(9, value.length), value]);
}

function register(value) {
  const field = Buffer.alloc(5);
  field[0] = 6;
  field.writeUInt32BE(value, 1);
  return field;
}

function measurement(profile, importWh) {
  const fields = [bytes(0x0f, 0, 0, 0, 1)];
  if (profile === "kaernten-iskra") {
    fields.push(bytes(12), clock, bytes(2, 12), octets(bytes(0, 0, 25, 9, 0, 255)),
      octets(Buffer.from("TEST")), octets(clock.subarray(5, 9)), octets(clock.subarray(0, 5)));
  } else {
    fields.push(bytes(0));
    if (profile === "wien-siemens") {
      fields.push(bytes(2, 10), octets(Buffer.from("TEST-DEVICE-0001")));
    } else {
      fields.push(bytes(2, 9));
    }
    const meterClock = Buffer.from(clock);
    if (profile === "wien-landis") meterClock.writeUInt16BE(0x8000, 9);
    fields.push(octets(meterClock));
  }
  const registers = [importWh, 0, 10, 20, 625, 0, 0, 0];
  if (profile === "kaernten-iskra") registers.length = 6;
  fields.push(...registers.map(register));
  if (profile === "kaernten-iskra") fields.push(octets(bytes()), octets(bytes()));
  return Buffer.concat(fields);
}

// HDLC FCS, CRC-16/IBM-SDLC in wire order.
function checksum(data) {
  let crc = 0xffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0x8408 : 0);
  }
  crc ^= 0xffff;
  return bytes(crc & 255, crc >>> 8);
}

function telegram(profile, title, importWh) {
  const id = Buffer.from(title);
  // An interior 0x7e also exercises segmentation of serial reads.
  const counter = bytes(0, 0, 0, 0x7e);
  const cipher = createCipheriv("aes-128-gcm", testKey, Buffer.concat([id, counter]));
  const ciphertext = Buffer.concat([cipher.update(measurement(profile, importWh)), cipher.final()]);
  const payload = Buffer.concat([bytes(0xe6, 0xe7, 0, 0xdb, 8), id,
    bytes(ciphertext.length + 5, 0x20), counter, ciphertext]);
  const header = bytes(0xa0, payload.length + 10, 0x11, 0x02, 0x23, 0x13);
  const contents = Buffer.concat([header, checksum(header), payload]);
  return Buffer.concat([bytes(0x7e), contents, checksum(contents), bytes(0x7e)]).toString("hex");
}

const frames = {
  "wien-iskra": telegram("wien-iskra", "ISKTEST1", 1234567),
  "wien-siemens": telegram("wien-siemens", "SMSTEST2", 2345678),
  "kaernten-iskra": telegram("kaernten-iskra", "ISKTEST3", 3456789),
  "wien-landis": telegram("wien-landis", "LGZTEST4", 4567890),
};
writeFileSync(join(__dirname, "..", "tests", "synthetic-frames.json"), JSON.stringify(frames, null, 2) + "\n");
