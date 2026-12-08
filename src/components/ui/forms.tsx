"use client";
import { Switch as AriaSwitch } from "react-aria-components";
import { useId, type ReactNode } from "react";

const input = "min-h-12 w-full rounded-xl border-2 border-line bg-surface px-3 py-2 text-base text-ink placeholder:text-muted focus:border-ink";

export function Field({ label, hint, error, children, id }: { label: ReactNode; hint?: ReactNode; error?: string | null; children: (id: string, describedBy?: string) => ReactNode; id?: string }) {
  const gen = useId();
  const fid = id ?? gen;
  const hid = hint ? `${fid}-hint` : undefined;
  const eid = error ? `${fid}-err` : undefined;
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={fid} className="font-semibold">{label}</label>
      {hint && <p id={hid} className="text-sm text-muted">{hint}</p>}
      {children(fid, [hid, eid].filter(Boolean).join(" ") || undefined)}
      {error && <p id={eid} role="alert" className="text-sm font-semibold text-alert-text">{error}</p>}
    </div>
  );
}

export function TextField({ label, hint, error, ...p }: { label: ReactNode; hint?: ReactNode; error?: string | null } & React.InputHTMLAttributes<HTMLInputElement>) {
  return <Field label={label} hint={hint} error={error}>{(id, d) => <input id={id} aria-describedby={d} aria-invalid={!!error} className={input} {...p} />}</Field>;
}

export function TextArea({ label, hint, error, ...p }: { label: ReactNode; hint?: ReactNode; error?: string | null } & React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <Field label={label} hint={hint} error={error}>{(id, d) => <textarea id={id} aria-describedby={d} aria-invalid={!!error} className={`${input} min-h-24`} {...p} />}</Field>;
}

export function Select({ label, hint, options, ...p }: { label: ReactNode; hint?: ReactNode; options: { value: string; label: string }[] } & React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <Field label={label} hint={hint}>
      {(id, d) => (
        <select id={id} aria-describedby={d} className={input} {...p}>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      )}
    </Field>
  );
}

export function Checkbox({ label, hint, ...p }: { label: ReactNode; hint?: ReactNode } & React.InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <input id={id} type="checkbox" className="mt-1 h-6 w-6 shrink-0 accent-[var(--ink)]" {...p} />
      <label htmlFor={id} className="min-h-12 flex-1"><span className="font-semibold">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</label>
    </div>
  );
}

export function Switch({ label, hint, isSelected, onChange, isDisabled }: { label: ReactNode; hint?: ReactNode; isSelected: boolean; onChange: (v: boolean) => void; isDisabled?: boolean }) {
  return (
    <AriaSwitch isSelected={isSelected} onChange={onChange} isDisabled={isDisabled}
      className="group flex min-h-12 cursor-pointer items-center justify-between gap-4 py-2 data-[disabled]:opacity-50">
      <span><span className="font-semibold">{label}</span>{hint && <span className="block text-sm text-muted">{hint}</span>}</span>
      <span aria-hidden className="flex h-8 w-14 shrink-0 items-center rounded-full border-2 border-ink bg-surface-2 px-1 group-data-[selected]:bg-teal group-data-[focus-visible]:outline group-data-[focus-visible]:outline-3 group-data-[focus-visible]:outline-[var(--focus)]">
        <span className="motion-state h-5 w-5 rounded-full bg-ink group-data-[selected]:translate-x-6 group-data-[selected]:bg-white" />
      </span>
    </AriaSwitch>
  );
}

export function RadioCards<T extends string>({ legend, value, onChange, options }: { legend: ReactNode; value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode; hint?: ReactNode }[] }) {
  const name = useId();
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 font-semibold">{legend}</legend>
      {options.map((o) => (
        <label key={o.value} className={`flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${value === o.value ? "border-ink bg-surface-2" : "border-line"}`}>
          <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} className="mt-1 h-5 w-5 accent-[var(--ink)]" />
          <span><span className="font-semibold">{o.label}</span>{o.hint && <span className="block text-sm text-muted">{o.hint}</span>}</span>
        </label>
      ))}
    </fieldset>
  );
}
