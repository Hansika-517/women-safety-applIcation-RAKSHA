// Interop check of the hand-written Web Push implementation (RFC 8291/8292) against the reference
// http_ece library: what the Edge Function encrypts, a real user agent can decrypt.
import { describe, expect, it } from "vitest";
import { createECDH, createPublicKey, verify } from "node:crypto";
// @ts-expect-error no types for http_ece
import ece from "http_ece";
import { encryptPayload, vapidHeader, b64uEncode, b64uDecode } from "../../supabase/functions/_shared/webpush";

describe("web push", () => {
  it("encrypts aes128gcm payloads that a user agent can decrypt", async () => {
    const ua = createECDH("prime256v1");
    ua.generateKeys();
    const auth = crypto.getRandomValues(new Uint8Array(16));
    const sub = { endpoint: "https://push.example/x", p256dh: b64uEncode(new Uint8Array(ua.getPublicKey())), auth: b64uEncode(auth) };
    const msg = JSON.stringify({ title: "RAKSHA", body: "test ✓ ಕನ್ನಡ हिन्दी" });
    const body = await encryptPayload(sub, new TextEncoder().encode(msg));
    const plain = ece.decrypt(Buffer.from(body), { version: "aes128gcm", privateKey: ua, authSecret: Buffer.from(auth) });
    expect(plain.toString("utf8")).toBe(msg);
  });

  it("signs a valid ES256 VAPID JWT for the push service origin", async () => {
    const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]);
    const pub = b64uEncode(new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey)));
    const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
    const h = await vapidHeader("https://fcm.googleapis.com/fcm/send/abc", { publicKey: pub, privateKey: jwk.d!, subject: "mailto:test@example.invalid" }, 1_800_000_000);
    const m = /^vapid t=([^,]+), k=(.+)$/.exec(h);
    expect(m).not.toBeNull();
    const [hdr, payload, sig] = m![1].split(".");
    const claims = JSON.parse(Buffer.from(b64uDecode(payload)).toString());
    expect(claims.aud).toBe("https://fcm.googleapis.com");
    expect(claims.exp).toBeGreaterThan(1_800_000_000);
    expect(m![2]).toBe(pub);
    const key = createPublicKey({ key: { ...(await crypto.subtle.exportKey("jwk", kp.publicKey)) } as never, format: "jwk" });
    const ok = verify("sha256", Buffer.from(`${hdr}.${payload}`), { key, dsaEncoding: "ieee-p1363" }, Buffer.from(b64uDecode(sig)));
    expect(ok).toBe(true);
  });
});
