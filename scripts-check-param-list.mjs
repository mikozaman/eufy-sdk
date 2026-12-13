// Compares two different cloud endpoints for the same device:
//   - getDeviceRaw()        -> device-list record (source of charging_days, currently wrong: 0)
//   - getDeviceParamList()  -> devicemanage's own raw param_type/param_value list (undecoded)
// Prints both, and flags any param_type whose numeric value is close to the real days-since-charge
// (edit REAL_DAYS below to match reality at the time you run this).
import { EufyMega, FileSessionStore, FileFcmStore } from "@mega-yfue/eufy-sdk";
import readline from "node:readline/promises";

const EMAIL = "ton_email_eufy";
const PASSWORD = "ton_NOUVEAU_mot_de_passe";
const COUNTRY = "SA";
const DEVICE_SN = "T8210P33212124D1";
const REAL_DAYS = 36; // update this to today's true "days since last charge" before running

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

const eufy = new EufyMega({
  email: EMAIL,
  password: PASSWORD,
  countryCode: COUNTRY,
  store: new FileSessionStore("./check-session.json"),
  pushStore: new FileFcmStore("./check-push-session.json"),
});

let result = await eufy.login();
while (result.status !== "ok") {
  if (result.status === "captcha") {
    console.log("Captcha image (base64 PNG):");
    console.log(result.image);
    const answer = await rl.question("Captcha answer: ");
    result = await eufy.solveCaptcha(answer);
  } else if (result.status === "2fa") {
    console.log(`2FA code sent via: ${result.method}`);
    const code = await rl.question("Verification code: ");
    result = await eufy.submitVerifyCode(code);
  } else {
    throw new Error(`Unexpected login status: ${result.status}`);
  }
}
console.log("Logged in.\n");

console.log("=== getDeviceRaw() — device-list record (get_devs_list) ===");
const raw = await eufy.getDeviceRaw(DEVICE_SN);
console.log("charging_days:", raw.charging_days);
console.log("Top-level keys:", Object.keys(raw).join(", "));

// getDeviceParamList() is owner-gated (code 20004 on a shared/member account, per the SDK's own doc
// comment on MegaHttpClient.getDeviceParamList) and may simply fail here — that's expected, not a bug.
// What we actually want is get_devs_list's OWN params array, if it has one, inside `raw` itself.
console.log("\n=== getDeviceParamList() — devicemanage raw params (may fail: owner-gated) ===");
try {
  const list = await eufy.getDeviceParamList(DEVICE_SN);
  const params = list.params ?? [];
  console.log(`${params.length} params returned.\n`);
  for (const p of params) {
    const n = Number(p.param_value);
    const closeToReal = Number.isFinite(n) && Math.abs(n - REAL_DAYS) <= 2;
    const ts = p.update_time ? new Date(Number(p.update_time) * 1000).toISOString() : "(no timestamp)";
    console.log(
      `param_type=${p.param_type}\tvalue=${JSON.stringify(p.param_value)}\tupdated=${ts}` +
        (closeToReal ? "   <-- CLOSE TO REAL_DAYS, LOOK AT THIS ONE" : ""),
    );
  }
} catch (e) {
  console.log(`(failed as expected on a non-owner account: ${e.message ?? e})`);
}

// The SDK's own doc comment says get_devs_list ALSO carries {param_type, param_value, update_time}
// and is NOT owner-gated. If that's true, it should be sitting right inside `raw` above, under some
// key (commonly "params"). Dump it explicitly so we don't miss it under a different key name.
console.log("\n=== Looking for a params-like array inside getDeviceRaw()'s raw record ===");
for (const [key, value] of Object.entries(raw)) {
  if (Array.isArray(value) && value.length && typeof value[0] === "object" && value[0] !== null) {
    console.log(`Array found under raw.${key} (${value.length} entries) — sample item:`);
    console.log(JSON.stringify(value[0]));
  }
}

console.log("\n=== Full raw record (for anything the two checks above missed) ===");
console.log(JSON.stringify(raw, null, 2));

rl.close();
process.exit(0);
