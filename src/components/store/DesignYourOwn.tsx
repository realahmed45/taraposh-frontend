"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Input, Notice, Textarea } from "@/components/ui/Field";
import { ApiError, call } from "@/lib/client";
import { dayToDate, days, shrinkImage } from "@/lib/custom";
import type { CustomChoice, CustomOptions } from "@/lib/custom";
import { cx, newId, normalizePkMobile, pkDate } from "@/lib/format";
import { loadSavedMeasurements, parseWidth, saveMeasurements } from "@/lib/measurements";
import type { City } from "@/lib/types";
import { QuoteLoading } from "./BagContents";
import { CityPicker } from "./CityPicker";
import { EmptyState } from "./Constellation";
import { DesignHand } from "./DesignHand";
import { MeasurementFields } from "./Measurements";

const DRAFT_KEY = "ds_custom_draft";
const IDEM_KEY = "ds_custom_key";
const MAX_FILE = 15 * 1024 * 1024;
const STEPS = ["Shape, length and finish", "Your idea", "Your size", "When you need it", "Your details"] as const;

interface Draft {
  shape: string;
  length: string;
  finish: string;
  description: string;
  colours: string[];
  vibe: string;
  sizeKind: "standard" | "measurements";
  standard: string;
  widths: string[];
  wantsDate: boolean;
  neededBy: string;
  name: string;
  phone: string;
  email: string;
  cityId: string;
  address: string;
}
const EMPTY: Draft = { shape: "", length: "", finish: "", description: "", colours: [], vibe: "", sizeKind: "standard", standard: "", widths: Array<string>(10).fill(""), wantsDate: false, neededBy: "", name: "", phone: "", email: "", cityId: "", address: "" };

/** Which step a server-side field error belongs to. */
function stepOfField(key: string): number {
  if (/^(shape|length|finish)/.test(key)) return 1;
  if (/^(description|colours|vibe)/.test(key)) return 2;
  if (/^size/.test(key)) return 3;
  if (/^neededBy/.test(key)) return 4;
  return 5;
}
const STEP_OF_CODE: Record<string, number> = { measurements_required: 3, too_soon: 4, invalid_date: 4, too_many_images: 2, bad_type: 2, too_large: 2, bad_image: 2, too_many_colours: 2 };

/** One-of-many choice shown as large tappable chips. */
function ChoiceGroup({ legend, name, options, value, onChange, error, optional }: { legend: string; name: string; options: { value: string; label: string; swatch?: string }[]; value: string; onChange: (v: string) => void; error?: string; optional?: boolean }) {
  return (
    <fieldset data-invalid={error ? "true" : undefined} tabIndex={error ? -1 : undefined} className="focus:outline-none">
      <legend className="mb-2 flex w-full items-baseline justify-between gap-3 text-sm font-semibold">
        <span>{legend}</span>
        {optional && <span className="text-xs font-normal text-ink-muted">Optional</span>}
      </legend>
      <div className="flex flex-wrap gap-2">
        {options.map((o) => {
          const on = value === o.value;
          return (
            <label key={o.value} className={cx("flex min-h-11 cursor-pointer items-center gap-2 rounded-md border bg-white px-4 text-[15px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-rani", on ? "border-raat font-semibold ring-2 ring-raat/15" : "border-line")}>
              <input type="radio" name={name} className="sr-only" checked={on} onChange={() => onChange(o.value)} />
              {o.swatch && <span className="size-4 rounded-full border border-line" style={{ background: o.swatch }} aria-hidden="true" />}
              {o.label}
            </label>
          );
        })}
      </div>
      {error && (
        <p role="alert" className="mt-1.5 text-sm text-error">
          {error}
        </p>
      )}
    </fieldset>
  );
}

const toOptions = (list: CustomChoice[]) => list.map((o) => ({ value: o.slug, label: o.name, swatch: o.swatch || undefined }));

export function DesignYourOwn({ options: savedOptions, cities: savedCities }: { options: CustomOptions | null; cities: City[] }) {
  const router = useRouter();
  const [options, setOptions] = useState(savedOptions);
  const [optionsError, setOptionsError] = useState(false);
  const [cities, setCities] = useState(savedCities);
  const [step, setStep] = useState(1);
  const [d, setD] = useState<Draft>(EMPTY);
  const [files, setFiles] = useState<{ id: string; file: File; url: string }[]>([]);
  const [remember, setRemember] = useState(true);
  const [prefilled, setPrefilled] = useState(false);
  const [terms, setTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  // The page is saved ahead of time; the choices and the earliest date are asked again
  // from the browser so they are always today's.
  const loadOptions = useCallback(() => {
    call<CustomOptions>("/custom/options")
      .then((o) => {
        setOptions(o);
        setOptionsError(false);
      })
      .catch(() => setOptionsError(true));
  }, []);
  useEffect(() => {
    loadOptions();
    if (!savedCities.length)
      call<{ cities: City[] }>("/cities")
        .then((r) => setCities(r.cities))
        .catch(() => undefined);
  }, [loadOptions, savedCities.length]);

  // Remember what was typed, so a refresh or a slow connection doesn't lose it. (Images are not kept.)
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as Partial<Draft> | null;
      const city = localStorage.getItem("ds_city") ?? "";
      const m = loadSavedMeasurements();
      // Measurements saved on this device fill the ten boxes, unless some were already typed.
      const useSaved = !!m && !(saved?.widths ?? []).some(Boolean);
      setD((x) => ({ ...x, cityId: city, ...(saved ?? {}), ...(useSaved && m ? { widths: m.map(String) } : {}) }));
      if (useSaved) setPrefilled(true);
    } catch {
      /* ignore */
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try {
      sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {
      /* ignore */
    }
  }, [d, loaded]);
  // Free the preview pictures when leaving.
  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => () => filesRef.current.forEach((f) => URL.revokeObjectURL(f.url)), []);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => {
    setD((x) => ({ ...x, [k]: v }));
    if (errors[k]) setErrors((e) => ({ ...e, [k]: "" }));
  };
  const text = (k: "description" | "name" | "phone" | "email" | "address" | "neededBy") => (e: { target: { value: string } }) => set(k, e.target.value);

  if (optionsError && !options)
    return (
      <EmptyState title="We couldn't load the design form" action={<Button onClick={loadOptions}>Try again</Button>}>
        Check your connection and try again.
      </EmptyState>
    );
  if (!options || sent) return <QuoteLoading />;
  if (!options.enabled)
    return (
      <EmptyState title="Custom orders are paused" action={<ButtonLink href="/shop">Shop the sets</ButtonLink>}>
        We aren&apos;t taking custom requests right now. Our ready-made sets are still here for you.
      </EmptyState>
    );

  const max = options.maxImages;
  const earliest = options.earliestDate;

  function validate(s: number): Record<string, string> {
    const e: Record<string, string> = {};
    if (!options) return e;
    if (s === 1) {
      if (options.shapes.length && !d.shape) e.shape = "Choose a shape.";
      if (options.lengths.length && !d.length) e.length = "Choose a length.";
      if (options.finishes.length && !d.finish) e.finish = "Choose a finish.";
    }
    if (s === 2) {
      if (d.description.trim().length < 10) e.description = "Tell us a little more about your idea (at least 10 characters).";
      if (files.some((f) => f.file.size > MAX_FILE)) e.images = "One of those images is over 15 MB. Remove it and choose a smaller one.";
    }
    if (s === 3) {
      if (d.sizeKind === "standard" && !d.standard) e.standard = "Choose your size, or send your measurements instead.";
      if (d.sizeKind === "measurements" && d.widths.some((w) => parseWidth(w) === null)) e.widths = "Fill in all ten widths.";
    }
    if (s === 4 && d.wantsDate) {
      if (!d.neededBy) e.neededBy = "Choose the date, or pick “No fixed date”.";
      else if (d.neededBy < earliest) e.neededBy = `The earliest date we can make it for is ${pkDate(dayToDate(earliest))}.`;
    }
    if (s === 5) {
      if (d.name.trim().length < 2) e.name = "Enter your full name.";
      if (!normalizePkMobile(d.phone)) e.phone = "Enter a Pakistani mobile number, like 0300 1234567.";
      if (d.email.trim() && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email.trim())) e.email = "That email doesn't look right. Fix it or leave it empty.";
      if (!d.cityId) e.cityId = "Choose your city from the list.";
      if (d.address.trim().length < 8) e.address = "Add house number, street and area.";
      if (!terms) e.termsAccepted = "Please tick the box to accept the custom-order terms.";
    }
    return e;
  }

  function goTo(s: number) {
    setStep(s);
    setTimeout(() => {
      heading.current?.focus();
      heading.current?.scrollIntoView({ block: "start" });
    }, 30);
  }

  function focusFirstError() {
    setTimeout(() => {
      const first = document.querySelector<HTMLElement>("[aria-invalid='true'], [data-invalid='true']");
      first?.focus();
      first?.scrollIntoView({ block: "center" });
    }, 30);
  }

  function addFiles(list: FileList | null) {
    if (!list?.length) return;
    const room = max - files.length;
    const picked = Array.from(list).slice(0, Math.max(0, room));
    setFiles((f) => [...f, ...picked.map((file) => ({ id: newId(8), file, url: URL.createObjectURL(file) }))]);
    setErrors((e) => ({ ...e, images: list.length > room ? `You can add up to ${max} images. We kept the first ${max}.` : "" }));
    if (fileInput.current) fileInput.current.value = "";
  }

  function removeFile(id: string) {
    setFiles((f) => {
      const gone = f.find((x) => x.id === id);
      if (gone) URL.revokeObjectURL(gone.url);
      return f.filter((x) => x.id !== id);
    });
    setErrors((e) => ({ ...e, images: "" }));
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    if (busy) return;
    const e = validate(step);
    setErrors(e);
    setFormError(null);
    if (Object.keys(e).length) return focusFirstError();
    if (step < 5) return goTo(step + 1);

    setBusy(true);
    // One key per request: a double tap or a retry can never send it twice.
    let key = "";
    try {
      key = sessionStorage.getItem(IDEM_KEY) ?? "";
      if (!key) {
        key = newId(32);
        sessionStorage.setItem(IDEM_KEY, key);
      }
    } catch {
      key = newId(32);
    }
    const measurements = d.sizeKind === "measurements" ? d.widths.map((w) => parseWidth(w) ?? 0) : null;
    try {
      const form = new FormData();
      form.append(
        "data",
        JSON.stringify({
          idempotencyKey: key,
          shape: d.shape || undefined,
          length: d.length || undefined,
          finish: d.finish || undefined,
          description: d.description.trim(),
          colours: d.colours,
          vibe: d.vibe || undefined,
          size: d.sizeKind === "measurements" ? { kind: "measurements", measurements } : { kind: "standard", standard: d.standard },
          neededBy: d.wantsDate ? d.neededBy : "",
          customer: { name: d.name.trim(), phone: d.phone.trim(), email: d.email.trim(), cityId: d.cityId, address: d.address.trim() },
          termsAccepted: terms,
        }),
      );
      for (const f of files) form.append("images", await shrinkImage(f.file), f.file.name || "reference.jpg");
      const r = await call<{ number: string; token: string }>("/custom/requests", { form });
      setSent(true);
      try {
        sessionStorage.removeItem(DRAFT_KEY);
        sessionStorage.removeItem(IDEM_KEY);
        localStorage.setItem("ds_city", d.cityId);
      } catch {
        /* ignore */
      }
      if (measurements && remember) saveMeasurements(measurements);
      router.replace(`/q/${encodeURIComponent(r.token)}?sent=1`);
    } catch (err) {
      const x = err as ApiError;
      const fields: Record<string, string> = {};
      for (const [k, v] of Object.entries(x.fields ?? {})) fields[k.replace(/^customer\./, "").replace(/^size\..*/, d.sizeKind === "measurements" ? "widths" : "standard")] = v;
      setErrors(fields);
      setFormError(x.status === 413 ? "Those images are too large to send together. Remove one or two and try again." : x.message || "We couldn't send your request. Please try again.");
      const firstField = Object.keys(x.fields ?? {})[0];
      const target = firstField ? stepOfField(firstField) : STEP_OF_CODE[x.code];
      if (target && target !== step) setStep(target);
      setBusy(false);
      setTimeout(() => document.getElementById("design-error")?.focus(), 50);
    }
  }

  const city = cities.find((c) => c.id === d.cityId);
  const pickedNames = (list: CustomChoice[], slug: string) => list.find((o) => o.slug === slug)?.name ?? "";
  const summary: [string, string][] = [
    ["Set", [pickedNames(options.shapes, d.shape), pickedNames(options.lengths, d.length), pickedNames(options.finishes, d.finish)].filter(Boolean).join(" · ")],
    ["Colours", d.colours.map((c) => pickedNames(options.colours, c)).filter(Boolean).join(", ")],
    ["Size", d.sizeKind === "measurements" ? "Made to your measurements" : d.standard],
    ["Needed by", d.wantsDate && d.neededBy ? pkDate(dayToDate(d.neededBy)) : "No fixed date"],
    ["Reference images", files.length ? String(files.length) : "None"],
  ];

  return (
    <div className="container-page max-w-3xl pb-12 pt-6 lg:pt-10">
      <h1 className="text-[32px] lg:text-[48px]">Design your own</h1>
      <p className="mt-1 text-ink-muted">Tell us your idea in five short steps. We reply with a price and a making time. Nothing to pay until you accept.</p>

      <div className="mt-6 flex items-center gap-4 rounded-md bg-white p-4 sm:gap-6 sm:p-5">
        <DesignHand lit={step} className="w-20 shrink-0 sm:w-24" label={`Step ${step} of 5: ${step} of five nails lit`} />
        <div className="min-w-0">
          <p className="tnum text-sm text-ink-muted" aria-live="polite">
            Step {step} of 5
          </p>
          <h2 ref={heading} tabIndex={-1} className="mt-0.5 scroll-mt-24 text-2xl focus:outline-none sm:text-3xl">
            {STEPS[step - 1]}
          </h2>
        </div>
      </div>

      <form onSubmit={submit} noValidate className="mt-6 space-y-6">
        {formError && (
          <div id="design-error" tabIndex={-1}>
            <Notice tone="error" title={formError} />
          </div>
        )}

        {step === 1 && (
          <>
            {options.shapes.length > 0 && <ChoiceGroup legend="Shape" name="shape" options={toOptions(options.shapes)} value={d.shape} onChange={(v) => set("shape", v)} error={errors.shape} />}
            {options.lengths.length > 0 && <ChoiceGroup legend="Length" name="length" options={toOptions(options.lengths)} value={d.length} onChange={(v) => set("length", v)} error={errors.length} />}
            {options.finishes.length > 0 && <ChoiceGroup legend="Finish" name="finish" options={toOptions(options.finishes)} value={d.finish} onChange={(v) => set("finish", v)} error={errors.finish} />}
          </>
        )}

        {step === 2 && (
          <>
            <Textarea
              label="Describe your idea"
              name="description"
              rows={5}
              maxLength={1000}
              value={d.description}
              onChange={text("description")}
              error={errors.description}
              placeholder="Colours, patterns, small details, and what it's for"
              hint="Original designs only: we can't make characters, logos or brand marks."
              required
            />

            {options.colours.length > 0 && (
              <fieldset>
                <legend className="mb-2 flex w-full items-baseline justify-between gap-3 text-sm font-semibold">
                  <span>Colours, up to three</span>
                  <span className="text-xs font-normal text-ink-muted">Optional</span>
                </legend>
                <div className="flex flex-wrap gap-2">
                  {options.colours.map((c) => {
                    const on = d.colours.includes(c.slug);
                    const full = !on && d.colours.length >= 3;
                    return (
                      <label key={c.slug} className={cx("flex min-h-11 items-center gap-2 rounded-md border bg-white px-3.5 text-[15px] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-rani", on ? "border-raat font-semibold ring-2 ring-raat/15" : "border-line", full ? "cursor-not-allowed opacity-50" : "cursor-pointer")}>
                        <input type="checkbox" className="sr-only" checked={on} disabled={full} onChange={() => set("colours", on ? d.colours.filter((x) => x !== c.slug) : [...d.colours, c.slug])} />
                        {c.swatch && <span className="size-4 rounded-full border border-line" style={{ background: c.swatch }} aria-hidden="true" />}
                        {c.name}
                      </label>
                    );
                  })}
                </div>
                {errors.colours && (
                  <p role="alert" className="mt-1.5 text-sm text-error">
                    {errors.colours}
                  </p>
                )}
              </fieldset>
            )}

            {options.vibes.length > 0 && <ChoiceGroup legend="Vibe" name="vibe" optional options={[{ value: "", label: "No preference" }, ...toOptions(options.vibes)]} value={d.vibe} onChange={(v) => set("vibe", v)} error={errors.vibe} />}

            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3 text-sm font-semibold">
                <label htmlFor="design-images">Reference images, up to {max}</label>
                <span className="text-xs font-normal text-ink-muted">Optional</span>
              </div>
              {files.length > 0 && (
                <ul className="mb-3 grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {files.map((f, i) => (
                    <li key={f.id} className="relative overflow-hidden rounded-md border border-line bg-chaandi">
                      {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of the customer's own file */}
                      <img src={f.url} alt={`Reference image ${i + 1}`} className="aspect-square w-full object-cover" />
                      <button type="button" onClick={() => removeFile(f.id)} className="absolute right-0 top-0 grid size-11 place-items-center" aria-label={`Remove reference image ${i + 1}`}>
                        <span className="grid size-7 place-items-center rounded-full bg-raat text-white" aria-hidden="true">
                          <svg viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                            <path d="m5 5 10 10M15 5 5 15" />
                          </svg>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {files.length < max && (
                <input
                  ref={fileInput}
                  id="design-images"
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                  onChange={(e) => addFiles(e.target.files)}
                  aria-invalid={!!errors.images || undefined}
                  className="block w-full rounded-md border border-line bg-white text-sm file:mr-3 file:min-h-12 file:border-0 file:bg-raat file:px-4 file:font-semibold file:text-white"
                />
              )}
              {errors.images ? (
                <p role="alert" className="mt-1.5 text-sm text-error">
                  {errors.images}
                </p>
              ) : (
                <p className="mt-1.5 text-sm text-ink-muted">Photos or screenshots that show what you have in mind. Only our team can see them.</p>
              )}
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">How should we size your set?</legend>
              <div className="space-y-2">
                {(
                  [
                    ["standard", "A standard size", "Choose this if you already know your size."],
                    ["measurements", "Made to my measurements", "Send the width of each nail and we make every nail to fit."],
                  ] as const
                ).map(([kind, title, hint]) => {
                  const on = d.sizeKind === kind;
                  return (
                    <label key={kind} className={cx("flex min-h-14 cursor-pointer items-start gap-3 rounded-md border bg-white px-4 py-3.5", on ? "border-raat ring-2 ring-raat/15" : "border-line")}>
                      <input type="radio" name="sizeKind" className="mt-1 size-4 accent-[var(--color-raat)]" checked={on} onChange={() => { set("sizeKind", kind); setErrors({}); }} />
                      <span>
                        <span className="block font-semibold">{title}</span>
                        <span className="block text-sm text-ink-muted">{hint}</span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
            {d.sizeKind === "standard" ? (
              <>
                <ChoiceGroup legend="Your size" name="standard" options={options.sizes.map((s) => ({ value: s, label: s }))} value={d.standard} onChange={(v) => set("standard", v)} error={errors.standard} />
                <p className="text-sm text-ink-muted">
                  Not sure?{" "}
                  <Link href="/p/size-guide" className="font-medium text-ink underline underline-offset-4">
                    See the size guide
                  </Link>
                  , or send your measurements instead.
                </p>
              </>
            ) : (
              <MeasurementFields
                values={d.widths}
                onChange={(i, t) => {
                  setD((x) => ({ ...x, widths: x.widths.map((w, j) => (j === i ? t : w)) }));
                  setPrefilled(false);
                }}
                showErrors={!!errors.widths}
                remember={remember}
                onRemember={setRemember}
                prefilled={prefilled}
              />
            )}
          </>
        )}

        {step === 4 && (
          <>
            <Notice tone="info" title={`The earliest date you can choose is ${pkDate(dayToDate(earliest))}`}>
              A custom set takes at least {days(options.minMakingDays)} to make. Your quote will tell you the exact making time, and delivery comes after that.
            </Notice>
            <fieldset>
              <legend className="mb-2 text-sm font-semibold">Do you need it by a certain date?</legend>
              <div className="space-y-2">
                {(
                  [
                    [false, "No fixed date"],
                    [true, "Yes, I need it by a date"],
                  ] as const
                ).map(([want, title]) => (
                  <label key={title} className={cx("flex min-h-13 cursor-pointer items-center gap-3 rounded-md border bg-white px-4 py-3", d.wantsDate === want ? "border-raat ring-2 ring-raat/15" : "border-line")}>
                    <input type="radio" name="wantsDate" className="size-4 accent-[var(--color-raat)]" checked={d.wantsDate === want} onChange={() => set("wantsDate", want)} />
                    <span className="font-semibold">{title}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {d.wantsDate && <Input label="I need it by" name="neededBy" type="date" min={earliest} value={d.neededBy} onChange={text("neededBy")} error={errors.neededBy} hint="For a wedding or an event, choose a day or two before it." />}
          </>
        )}

        {step === 5 && (
          <>
            <fieldset className="space-y-4">
              <legend className="sr-only">Your details</legend>
              <Input label="Full name" name="name" autoComplete="name" value={d.name} onChange={text("name")} error={errors.name} required />
              <Input label="Mobile number" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0300 1234567" value={d.phone} onChange={text("phone")} error={errors.phone} hint="We'll message you here with your quote." required />
              <Input label="Email" name="email" type="email" inputMode="email" autoComplete="email" placeholder="you@example.com" optional value={d.email} onChange={text("email")} error={errors.email} hint="Get your quote by email too." />
              <CityPicker
                cities={cities}
                value={d.cityId}
                onChange={(id) => {
                  setD((x) => ({ ...x, cityId: id }));
                  if (id) setErrors((e) => ({ ...e, cityId: "" }));
                }}
                error={errors.cityId}
              />
              {city && (
                <p className="text-sm text-ink-muted">
                  Delivery to {city.name} usually takes {city.etaMinDays} to {city.etaMaxDays} working days after your set is made.
                </p>
              )}
              <Textarea label="Address" name="address" autoComplete="street-address" rows={2} placeholder="House number, street, area" value={d.address} onChange={text("address")} error={errors.address} required />
            </fieldset>

            <section className="rounded-md bg-white p-4" aria-label="Your request">
              <h3 className="font-sans text-xs font-semibold uppercase tracking-[0.12em] text-ink-muted">Your request</h3>
              <dl className="mt-2 grid grid-cols-[120px_1fr] gap-x-3 gap-y-1 text-[15px]">
                {summary
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-ink-muted">{k}</dt>
                      <dd>{v}</dd>
                    </div>
                  ))}
              </dl>
            </section>

            <div className="rounded-md border border-line bg-white p-4">
              <h3 className="font-sans text-sm font-semibold">Custom-order terms</h3>
              <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink-muted">
                <li>Original designs only. We don&apos;t make protected characters, logos or brand marks, and we may decline a request that asks for them.</li>
                <li>Custom sets are paid in advance, in full or as the deposit shown on your quote.</li>
                <li>Once we start making your set, it can&apos;t be cancelled or refunded.</li>
              </ul>
              <label className="mt-3 flex min-h-11 cursor-pointer items-start gap-3 text-[15px]">
                <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-[var(--color-raat)]" checked={terms} onChange={(e) => { setTerms(e.target.checked); setErrors((x) => ({ ...x, termsAccepted: "" })); }} aria-invalid={!!errors.termsAccepted || undefined} aria-describedby={errors.termsAccepted ? "terms-err" : undefined} />
                <span>
                  I agree to the custom-order terms above and the{" "}
                  <Link href={options.termsPath} target="_blank" className="underline underline-offset-2">
                    shop terms
                  </Link>
                  .
                </span>
              </label>
              {errors.termsAccepted && (
                <p id="terms-err" role="alert" className="mt-1.5 text-sm text-error">
                  {errors.termsAccepted}
                </p>
              )}
            </div>
          </>
        )}

        <div className="flex flex-col-reverse gap-3 sm:flex-row sm:justify-between">
          {step > 1 ? (
            <Button variant="secondary" size="lg" onClick={() => { setErrors({}); setFormError(null); goTo(step - 1); }} disabled={busy}>
              Back
            </Button>
          ) : (
            <span />
          )}
          <Button type="submit" size="lg" loading={busy} loadingText="Sending your request…" className="sm:min-w-52">
            {step < 5 ? `Next: ${STEPS[step].toLowerCase()}` : "Send my request"}
          </Button>
        </div>
        {step === 5 && <p className="text-center text-sm text-ink-muted">This sends a request, not an order. You pay nothing until you accept our quote.</p>}
      </form>
    </div>
  );
}
