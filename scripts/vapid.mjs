// Generates a VAPID key pair for Web Push. Public key -> NEXT_PUBLIC_VAPID_PUBLIC_KEY.
// Private key (raw d, base64url) -> Edge Function secret VAPID_PRIVATE_KEY. Never commit the private key.
import { webcrypto as c } from "node:crypto";
const kp = await c.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
const raw = Buffer.from(await c.subtle.exportKey("raw", kp.publicKey)).toString("base64url");
const jwk = await c.subtle.exportKey("jwk", kp.privateKey);
console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${raw}`);
console.log(`VAPID_PUBLIC_KEY=${raw}`);
console.log(`VAPID_PRIVATE_KEY=${jwk.d}`);
