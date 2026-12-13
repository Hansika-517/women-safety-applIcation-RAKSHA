"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { PublicShell } from "@/components/app/Shells";
import { Button, PageHeader, PageTitle } from "@/components/ui/basic";
import { TextField } from "@/components/ui/forms";
import { supabase } from "@/lib/supabase";
import { env, backendConfigured } from "@/lib/env";
import { useAuth } from "@/components/providers/Auth";

function SignInInner() {
  const t = useTranslations("signIn");
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next")?.startsWith("/") ? params.get("next")! : "/home";
  const { session, ready } = useAuth();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => { if (ready && session) router.replace(next); }, [ready, session, router, next]);
  // A copy without a server has no accounts: go straight to the app on this phone.
  const offlineCopy = !backendConfigured();
  useEffect(() => { if (offlineCopy) router.replace("/device"); }, [offlineCopy, router]);

  const sendCode = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase().auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) setErr(error.status === 429 ? t("rateLimited") : t("sendFailed"));
    else setStage("code");
  };
  const verify = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase().auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) setErr(t("codeWrong")); else router.replace(next);
  };
  const google = async () => {
    await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/sign-in?next=${encodeURIComponent(next)}` } });
  };

  if (offlineCopy) return null;
  return (
    <div className="mx-auto flex max-w-md flex-col gap-4">
      <PageTitle title={t("title")} />
      <PageHeader title={t("title")} lead={t("lead")} />
      {stage === "email" ? (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); sendCode(); }}>
          <TextField label={t("email")} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          <Button type="submit" disabled={busy || !email.includes("@")}>{t("sendCode")}</Button>
          {env.googleAuth && <Button variant="secondary" onClick={google}>{t("google")}</Button>}
          <p className="text-sm text-muted">{t("adultsOnly")}</p>
        </form>
      ) : (
        <form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); verify(); }}>
          <p role="status">{t("codeSent", { email })}</p>
          <TextField label={t("code")} inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
          <Button type="submit" disabled={busy || code.length < 6}>{t("verify")}</Button>
          <Button variant="ghost" onClick={() => setStage("email")}>{t("changeEmail")}</Button>
        </form>
      )}
      {err && <p role="alert" className="font-semibold text-alert-text">{err}</p>}
      <a href="tel:112" className="mx-auto mt-2 inline-flex min-h-12 items-center px-4 font-semibold text-alert-text">{t("call112")}</a>
    </div>
  );
}

export default function SignIn() {
  return <PublicShell><Suspense><SignInInner /></Suspense></PublicShell>;
}
