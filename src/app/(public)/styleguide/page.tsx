"use client";
// /styleguide: tokens, logo and usage rules, and every shared component, for review and approval.
import { useState } from "react";
import { LogoSymbol, Lockup, Wordmark } from "@/components/brand/Logo";
import { Banner, Button, Card, EmptyState, PageTitle, StatusBadge, Badge } from "@/components/ui/basic";
import { SOSButton, Call112 } from "@/components/ui/sos";
import { StatusPath, DeliveryRow } from "@/components/ui/status";
import { PlaceItem, VerificationBadge } from "@/components/ui/places";
import { ContactItem } from "@/components/ui/contacts";
import { ConfirmDialog, BottomSheet } from "@/components/ui/dialogs";
import { TextField, Select, Checkbox, Switch, TextArea, RadioCards } from "@/components/ui/forms";
import { MapView } from "@/components/ui/map";

const COLORS: [string, string, string][] = [
  ["Ink", "#1F1B3A", "Text and primary surfaces · 15.4:1 on Paper"],
  ["Paper", "#FAF7F2", "Background"],
  ["Marigold", "#F2A93B", "Fills and highlights only, with Ink text (8.2:1). Never text on Paper (1.9:1)."],
  ["Marigold deep", "#8A5A0B", "Marigold-family text and icons on light surfaces · 5.5:1"],
  ["Teal", "#146C63", "Confirmed and safe states · 5.9:1"],
  ["Alert red", "#C62828", "SOS and active emergencies only · white text 5.6:1"],
];

export default function Styleguide() {
  const [dlg, setDlg] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [sw, setSw] = useState(true);
  const [radio, setRadio] = useState<"tap" | "hold">("tap");
  const now = new Date().toISOString();
  return (
    <div className="flex flex-col gap-10">
      <PageTitle title="Style guide" />
      <header>
        <h1 className="font-display text-3xl font-semibold">RAKSHA style guide</h1>
        <p className="text-muted">Tokens, logo and shared components. English only: this page is for the project team. Shown for approval.</p>
      </header>

      <section aria-labelledby="logo">
        <h2 id="logo" className="font-display text-2xl font-semibold">Logo: her, protected</h2>
        <p className="mt-1 max-w-prose">RAKSHA means protection. A shield, the protection her trusted circle gives, holds a woman&apos;s figure in marigold. Her shoulders meet the base of the shield, so she and the protection form one shape. Below 24px the outline gets thicker so the mark stays clear.</p>
        <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card><p className="mb-2 text-sm font-semibold">Symbol, colour</p><LogoSymbol size={96} title="RAKSHA symbol" /></Card>
          <Card><p className="mb-2 text-sm font-semibold">Horizontal lockup</p><Lockup size={48} /></Card>
          <Card><p className="mb-2 text-sm font-semibold">Stacked lockup with tagline</p><Lockup layout="stacked" size={40} tagline /></Card>
          <Card><p className="mb-2 text-sm font-semibold">One colour</p><span className="text-ink"><Lockup size={40} tone="mono" /></span></Card>
          <div className="rounded-xl bg-[#12100E] p-4"><p className="mb-2 text-sm font-semibold text-[#FAF7F2]">Reversed</p><Lockup size={40} tone="reversed" /></div>
          <Card><p className="mb-2 text-sm font-semibold">Small sizes (48, 32, 24, 16 px)</p><div className="flex items-end gap-4"><LogoSymbol size={48} /><LogoSymbol size={32} /><LogoSymbol size={24} /><LogoSymbol size={16} /></div></Card>
        </div>
        <ul className="mt-4 list-disc space-y-1 pl-5 text-[0.95rem]">
          <li>Write the name RAKSHA in capitals, in Latin script in every language.</li>
          <li>Logo colours are Ink and Marigold only. Alert red is never used in the logo.</li>
          <li>Keep clear space of at least the dot&apos;s diameter around the symbol. Do not rotate, outline or add effects.</li>
          <li>Do not close the circle and do not replace the dot with a pin, shield or silhouette.</li>
          <li>Discreet and duress screens never show the logo.</li>
        </ul>
        <div className="mt-3 flex items-center gap-2"><span className="text-sm">Wordmark alone:</span><Wordmark size={28} /></div>
      </section>

      <section aria-labelledby="colors">
        <h2 id="colors" className="font-display text-2xl font-semibold">Colour tokens</h2>
        <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {COLORS.map(([n, hex, use]) => (
            <li key={n} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3">
              <span aria-hidden className="h-14 w-14 shrink-0 rounded-lg border border-line" style={{ background: hex }} />
              <span><span className="block font-semibold">{n} <code className="text-sm">{hex}</code></span><span className="block text-sm text-muted">{use}</span></span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-sm text-muted">Dark theme uses equivalent tokens (text #F3EFE7 on #14122A, 15.9:1). Switch theme in Settings.</p>
      </section>

      <section aria-labelledby="type">
        <h2 id="type" className="font-display text-2xl font-semibold">Type</h2>
        <p className="font-display text-4xl font-semibold">Bricolage Grotesque for display</p>
        <p className="text-lg">Noto Sans for text, at least 16px. <span lang="kn">ನೋಟೊ ಸ್ಯಾನ್ಸ್ ಕನ್ನಡ</span> · <span lang="hi">नोटो सैन्स देवनागरी</span></p>
      </section>

      <section aria-labelledby="buttons" className="flex flex-col gap-3">
        <h2 id="buttons" className="font-display text-2xl font-semibold">Buttons and SOS</h2>
        <div className="flex flex-wrap gap-2">
          <Button>Primary</Button><Button variant="secondary">Secondary</Button><Button variant="safe">I&apos;m safe</Button>
          <Button variant="highlight">Highlight</Button><Button variant="ghost">Ghost</Button><Button variant="alert">Alert</Button><Button disabled>Disabled</Button>
        </div>
        <div className="flex flex-wrap items-center gap-6">
          <SOSButton onTrigger={() => alert("SOSButton pressed (style guide only, nothing is sent)")} />
          <SOSButton mode="hold" size={160} onTrigger={() => alert("Hold completed (style guide only)")} />
          <Call112 />
        </div>
      </section>

      <section aria-labelledby="status" className="flex flex-col gap-3">
        <h2 id="status" className="font-display text-2xl font-semibold">StatusPath and DeliveryRow</h2>
        <StatusPath steps={["Queued", "Accepted", "Delivered", "Link opened", "Responding"].map((l, i) => ({ id: String(i), label: l }))} current={2} />
        <StatusPath steps={["Planned", "Travelling", "Check in due", "Arrived"].map((l, i) => ({ id: String(i), label: l }))} current={1} orientation="vertical" />
        <ul className="grid gap-2 sm:grid-cols-2">
          <DeliveryRow c={{ contact_id: "a", name: "Asha (example)", priority: 1, tier: "immediate", opened_at: now, acknowledged_at: now, no_live_channel: false,
            deliveries: [{ channel: "telegram", kind: "sos", round: 0, status: "accepted", attempts: 1, accepted_at: now, delivered_at: null, failed_at: null, last_error: null }] }} />
          <DeliveryRow c={{ contact_id: "b", name: "Meera (example)", priority: 2, tier: "immediate", opened_at: null, acknowledged_at: null, no_live_channel: false,
            deliveries: [{ channel: "push", kind: "sos", round: 0, status: "retry", attempts: 2, accepted_at: null, delivered_at: null, failed_at: null, last_error: "http_503" }] }} />
        </ul>
      </section>

      <section aria-labelledby="banners" className="flex flex-col gap-3">
        <h2 id="banners" className="font-display text-2xl font-semibold">Banners, badges, empty state</h2>
        <Banner tone="info" title="Information">Neutral guidance.</Banner>
        <Banner tone="safe" title="Confirmed">Asha has seen your alert.</Banner>
        <Banner tone="warn" title="Needs attention">Location permission is off.</Banner>
        <Banner tone="alert" title="NOT SENT YET">Your alert is saved on this phone and will be retried.</Banner>
        <Banner tone="demo" title="DEMO">Simulated, visibly labelled.</Banner>
        <div className="flex flex-wrap gap-2"><StatusBadge status="live" /><StatusBadge status="needs_key" /><StatusBadge status="demo" /><StatusBadge status="native" /><StatusBadge status="not_built" /><Badge tone="safe">Badge</Badge></div>
        <div className="flex flex-wrap gap-2"><VerificationBadge tier="partner" /><VerificationBadge tier="verified" /><VerificationBadge tier="public_listing" /><VerificationBadge tier="community_suggestion" /></div>
        <EmptyState title="No trusted contacts yet" body="Add someone you trust. They must accept before they can receive alerts." action={<Button>Add contact</Button>} />
      </section>

      <section aria-labelledby="items" className="flex flex-col gap-3">
        <h2 id="items" className="font-display text-2xl font-semibold">PlaceItem and ContactItem (example data)</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          <PlaceItem p={{ id: "x", kind: "pharmacy", name: "Example Pharmacy", address: "Example Road", phone: null, hours: "Mo-Su 08:00-22:00", offers: ["wait_indoors", "charge_phone"], tier: "verified",
            source: "partner", verified_until: null, last_refreshed_at: now, last_verified: { method: "visit", at: now }, lat: 12.9, lng: 77.5, distance_m: 420 }} />
          <ContactItem c={{ id: "c", name: "Example contact", relationship: "Sister", language: "en", priority: 1, tier: "immediate", status: "pending", phone_e164: null, email: null, telegram_chat_id: null }} />
        </ul>
      </section>

      <section aria-labelledby="forms" className="grid max-w-md gap-4">
        <h2 id="forms" className="font-display text-2xl font-semibold">Form fields</h2>
        <TextField label="Name" hint="Shown to your contacts" placeholder="Asha" />
        <TextField label="Phone" error="Enter a 10-digit mobile number" defaultValue="12" />
        <Select label="Language" options={[{ value: "en", label: "English" }, { value: "kn", label: "ಕನ್ನಡ" }]} />
        <TextArea label="Notes" />
        <Checkbox label="Share my location during an SOS" />
        <Switch label="Discreet mode" hint="Neutral screen, no sound" isSelected={sw} onChange={setSw} />
        <RadioCards legend="How SOS starts" value={radio} onChange={setRadio} options={[{ value: "tap", label: "Tap once" }, { value: "hold", label: "Press and hold" }]} />
      </section>

      <section aria-labelledby="dialogs" className="flex flex-col gap-3">
        <h2 id="dialogs" className="font-display text-2xl font-semibold">ConfirmDialog, BottomSheet, MapView</h2>
        <div className="flex gap-2"><Button variant="secondary" onClick={() => setDlg(true)}>Open ConfirmDialog</Button><Button variant="secondary" onClick={() => setSheet(true)}>Open BottomSheet</Button></div>
        <ConfirmDialog open={dlg} onOpenChange={setDlg} title="Stop sharing?" body="Asha will stop seeing your location." confirmLabel="Stop sharing" onConfirm={() => setDlg(false)} />
        <BottomSheet open={sheet} onOpenChange={setSheet} title="Bottom sheet"><p>Sheets hold short tasks without leaving the page.</p></BottomSheet>
        <MapView center={{ lat: 12.9274, lng: 77.5155 }} markers={[{ id: "1", lat: 12.9274, lng: 77.5155, label: "Example point", tone: "alert", radiusM: 120 }]} ariaLabel="Example map" />
      </section>
    </div>
  );
}
