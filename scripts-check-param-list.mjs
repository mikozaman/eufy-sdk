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

console.log("=== getDeviceRaw() — device-list record ===");
const raw = await eufy.getDeviceRaw(DEVICE_SN);
console.log("charging_days:", raw.charging_days);

console.log("\n=== getDeviceParamList() — devicemanage raw params ===");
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

rl.close();
process.exit(0);
