"use client";

import { useEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent, ReactNode } from "react";
import { Star } from "@/components/Logo";
import { Button } from "@/components/ui/Button";
import { Input, Notice } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { ImageField } from "@/components/admin/ImageField";
import { ProductPicker } from "@/components/admin/Pickers";
import { Badge, Card, ErrorState, Loading, PageHeader, Thumb } from "@/components/admin/ui";
import { BannerView } from "@/components/store/HomeBanner";
import { call } from "@/lib/client";
import { cx, newId } from "@/lib/format";
import { MAX_BANNER_DOTS, MAX_BANNER_SETS } from "@/lib/banner";
import type { Banner } from "@/lib/banner";
import { useAction, useLoad } from "@/lib/admin/hooks";
import { imgBody } from "@/lib/admin/types";
import type { Img } from "@/lib/admin/types";

interface SlideApi {
  hand: Img;
  productId: string;
  variantId: string | null;
  dots: { x: number; y: number }[];
  product: { title: string; slug: string; image: string; status: string; priceMin: number } | null;
}

interface BannerApi {
  draft: { sky: Img | null; woman: Img | null; intervalSeconds: number; slides: SlideApi[] };
  publishedAt: string | null;
  hasUnpublished: boolean;
}

interface Dot {
  key: string;
  x: number;
  y: number;
}

interface SetDraft {
  key: string;
  hand: Img | null;
  productId: string | null;
  variantId: string | null;
  title: string;
  slug: string;
  image: string;
  price: number;
  dots: Dot[];
}

const SIZES = [
  { id: "phone", label: "Phone", width: 360 },
  { id: "tablet", label: "Tablet", width: 768 },
  { id: "desktop", label: "Desktop", width: 1440 },
] as const;

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));
const emptySet = (): SetDraft => ({ key: newId(8), hand: null, productId: null, variantId: null, title: "", slug: "", image: "", price: 0, dots: [] });

export default function BannerPage() {
  const { data, loading, error, reload } = useLoad<BannerApi>("/admin/banner");
  if (error && !data) return <ErrorState message={error} onRetry={reload} />;
  if (!data || loading) {
    return (
      <>
        <PageHeader title="Banner" sub="The moving picture at the top of the home page." />
        <Loading rows={5} />
      </>
    );
  }
  return <BannerEditor initial={data} />;
}

function BannerEditor({ initial }: { initial: BannerApi }) {
  const toast = useToast();
  const act = useAction();
  const [sky, setSky] = useState<Img | null>(initial.draft.sky);
  const [woman, setWoman] = useState<Img | null>(initial.draft.woman);
  const [seconds, setSeconds] = useState(String(initial.draft.intervalSeconds || 6));
  const [sets, setSets] = useState<SetDraft[]>(() =>
    initial.draft.slides.map((s) => ({
      key: newId(8),
      hand: s.hand,
      productId: s.productId,
      variantId: s.variantId,
      title: s.product?.title ?? "A product that is no longer listed",
      slug: s.product?.slug ?? "",
      image: s.product?.image ?? "",
      price: s.product?.priceMin ?? 0,
      dots: s.dots.map((d) => ({ key: newId(8), x: d.x, y: d.y })),
    })),
  );
  const [current, setCurrent] = useState(0);
  const [picking, setPicking] = useState(false);
  const [status, setStatus] = useState({ publishedAt: initial.publishedAt, hasUnpublished: initial.hasUnpublished });
  const [dirty, setDirty] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [size, setSize] = useState<(typeof SIZES)[number]["id"]>("phone");
  const [replay, setReplay] = useState(0);

  const at = Math.min(current, Math.max(0, sets.length - 1));
  const set = sets[at] as SetDraft | undefined;
  const secs = Number(seconds);
  const secondsError = Number.isInteger(secs) && secs >= 3 && secs <= 20 ? null : "Use a whole number from 3 to 20.";

  function patchSet(key: string, patch: Partial<SetDraft>) {
    setDirty(true);
    setSets((s) => s.map((x) => (x.key === key ? { ...x, ...patch } : x)));
  }

  function addSet() {
    if (sets.length >= MAX_BANNER_SETS) return;
    setDirty(true);
    setSets((s) => [...s, emptySet()]);
    setCurrent(sets.length);
  }

  function removeSet(key: string) {
    setDirty(true);
    setSets((s) => s.filter((x) => x.key !== key));
    setCurrent((c) => Math.max(0, c - 1));
  }

  function moveSet(from: number, step: number) {
    const to = from + step;
    if (to < 0 || to >= sets.length) return;
    setDirty(true);
    setSets((s) => {
      const next = [...s];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
    setCurrent(to);
  }

  // What the shop would show for what is on this page right now.
  const complete = sets.filter((s) => s.hand && s.productId);
  const preview: Banner = {
    sky: sky ? { url: sky.url } : null,
    woman: woman ? { url: woman.url } : null,
    intervalSeconds: secondsError ? 6 : secs,
    slides: complete.map((s) => ({
      hand: s.hand ? { url: s.hand.url } : null,
      dots: s.dots.map((d) => ({ x: d.x, y: d.y })),
      product: { id: s.productId ?? "", slug: s.slug, title: s.title, priceMin: s.price, priceMax: s.price, inStock: true, image: s.image ? { url: s.image } : null },
      variantId: s.variantId,
      price: s.price,
      available: true,
    })),
  };

  async function save(publish: boolean) {
    setLocalError(null);
    if (secondsError) {
      setLocalError(`Seconds for each set: ${secondsError}`);
      return;
    }
    const unfinished = sets.findIndex((s) => !s.hand || !s.productId);
    if (unfinished >= 0) {
      setCurrent(unfinished);
      setLocalError(`Set ${unfinished + 1} needs a hand picture and a product. Finish it or remove it.`);
      return;
    }
    await act.run(publish ? "publish" : "save", async () => {
      const content = {
        sky: sky ? imgBody(sky) : null,
        woman: woman ? imgBody(woman) : null,
        intervalSeconds: secs,
        slides: sets.map((s) => ({
          hand: imgBody(s.hand as Img),
          productId: s.productId,
          variantId: s.variantId,
          dots: s.dots.map((d) => ({ x: d.x, y: d.y })),
        })),
      };
      const r = await call<BannerApi>("/admin/banner", { method: "PUT", body: { content, publish } });
      setStatus({ publishedAt: r.publishedAt, hasUnpublished: r.hasUnpublished });
      setDirty(false);
      toast(publish ? "Banner published. The shop shows it within a minute." : "Draft saved. The shop has not changed.");
    });
  }

  const width = SIZES.find((s) => s.id === size)?.width ?? 360;

  return (
    <>
      <PageHeader
        title="Banner"
        sub="The moving picture at the top of the home page: a sky, the woman, and one hand picture for each featured set."
        actions={dirty ? <Badge tone="warning">Changes not saved</Badge> : !status.publishedAt ? <Badge>Not published yet</Badge> : status.hasUnpublished ? <Badge tone="warning">Draft differs from the shop</Badge> : <Badge tone="success">Live on the shop</Badge>}
      />

      {!status.publishedAt && (
        <Notice className="mb-5">
          Until you publish, the shop shows a placeholder drawing. Upload your three pictures, check the preview, then press Publish. SETUP.md in the backend folder explains how to shoot each picture.
        </Notice>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <Card title="1. Sky and woman">
            <div className="space-y-5">
              <ImageField
                label="Sky"
                folder="looks"
                value={sky}
                onChange={(v) => {
                  setDirty(true);
                  setSky(v);
                }}
                hint="The night sky that fills the whole frame. 4:5, at least 1440 x 1800."
              />
              <ImageField
                label="Woman"
                folder="looks"
                value={woman}
                onChange={(v) => {
                  setDirty(true);
                  setWoman(v);
                }}
                hint="Cut out on a see-through background (PNG or WebP), on the same 4:5 frame as the sky. Without her hands."
              />
            </div>
          </Card>

          <Card
            title="2. Featured sets"
            actions={
              <Button variant="secondary" disabled={sets.length >= MAX_BANNER_SETS} onClick={addSet}>
                Add set
              </Button>
            }
          >
            {sets.length === 0 ? (
              <p className="py-4 text-center text-ink-muted">No sets yet. Add up to {MAX_BANNER_SETS}: each has its own hand picture and opens one product.</p>
            ) : (
              <div className="space-y-4">
                <div role="tablist" aria-label="Featured sets" className="flex flex-wrap gap-2">
                  {sets.map((s, i) => (
                    <button
                      key={s.key}
                      type="button"
                      role="tab"
                      aria-selected={i === at}
                      onClick={() => setCurrent(i)}
                      className={cx("inline-flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm font-semibold", i === at ? "border-raat bg-raat text-white" : "border-line bg-white text-ink hover:border-raat")}
                    >
                      <span className="tnum">{i + 1}.</span>
                      <span className="max-w-32 truncate">{s.productId ? s.title : "New set"}</span>
                    </button>
                  ))}
                </div>

                {set && (
                  <div className="space-y-4">
                    <ImageField
                      label={`Hand picture for set ${at + 1}`}
                      folder="looks"
                      value={set.hand}
                      onChange={(v) => patchSet(set.key, { hand: v, ...(v ? {} : { dots: [] }) })}
                      hint="Her hands wearing this set, cut out on a see-through background, on the same 4:5 frame."
                    />

                    <div>
                      <p className="mb-1.5 text-sm font-semibold">Product this set opens</p>
                      <div className="flex flex-wrap items-center gap-3">
                        {set.productId && <Thumb src={set.image} size={40} />}
                        <p className="min-w-0 flex-1 truncate text-[15px]">{set.productId ? set.title : <span className="text-warning">No product chosen yet</span>}</p>
                        <Button variant="secondary" onClick={() => setPicking(true)}>
                          {set.productId ? "Change product" : "Choose product"}
                        </Button>
                      </div>
                    </div>

                    {set.hand ? (
                      <DotBoard sky={sky} woman={woman} hand={set.hand} dots={set.dots} onChange={(dots) => patchSet(set.key, { dots })} />
                    ) : (
                      <div className="rounded-lg border border-dashed border-line bg-white px-5 py-8 text-center text-ink-muted">Choose the hand picture, then tap each nail on it to place the ten dots of light.</div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
                      <Button variant="secondary" disabled={at === 0} onClick={() => moveSet(at, -1)}>
                        Show earlier
                      </Button>
                      <Button variant="secondary" disabled={at === sets.length - 1} onClick={() => moveSet(at, 1)}>
                        Show later
                      </Button>
                      <Button variant="danger" className="ml-auto" onClick={() => removeSet(set.key)}>
                        Remove set
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Card>

          <Card title="3. Timing">
            <Input
              label="Seconds each set stays"
              type="number"
              inputMode="numeric"
              min={3}
              max={20}
              step={1}
              value={seconds}
              onChange={(e) => {
                setDirty(true);
                setSeconds(e.target.value);
              }}
              error={secondsError}
              hint="The sets change by themselves in the order above. Visitors can also use the arrows."
            />
          </Card>
        </div>

        <div className="space-y-5">
          <Card
            title="4. Preview"
            actions={
              <Button variant="secondary" onClick={() => setReplay((r) => r + 1)}>
                Play again
              </Button>
            }
          >
            <div role="group" aria-label="Preview size" className="mb-3 flex flex-wrap gap-2">
              {SIZES.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={size === s.id}
                  onClick={() => setSize(s.id)}
                  className={cx("inline-flex min-h-11 items-center rounded-md border px-3 text-sm font-semibold", size === s.id ? "border-raat bg-raat text-white" : "border-line bg-white text-ink hover:border-raat")}
                >
                  {s.label} <span className="tnum ml-1.5 font-normal opacity-75">{s.width}</span>
                </button>
              ))}
            </div>
            <PreviewFrame width={width}>
              <BannerView key={`${size}-${replay}`} banner={preview} preview />
            </PreviewFrame>
            <p className="mt-3 text-sm text-ink-muted">
              This is what is on this page now, saved or not. Sets without a hand picture and a product are left out.
              {complete.length === 0 ? " With no finished set, the placeholder hands are drawn." : ""}
            </p>
          </Card>

          {(localError || act.error) && <Notice tone="error">{localError ?? act.error}</Notice>}

          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button variant="secondary" size="lg" disabled={!!act.busy} loading={act.busy === "save"} loadingText="Saving…" onClick={() => void save(false)}>
              Save draft
            </Button>
            <Button size="lg" disabled={!!act.busy} loading={act.busy === "publish"} loadingText="Publishing…" onClick={() => void save(true)}>
              Publish to the shop
            </Button>
          </div>
          <p className="text-right text-sm text-ink-muted">Save draft keeps your work without changing the shop. Publish puts it on the home page.</p>
        </div>
      </div>

      <ProductPicker
        open={picking}
        onClose={() => setPicking(false)}
        title="Choose the product for this set"
        onPick={(p) => {
          if (set) patchSet(set.key, { productId: p.id, variantId: null, title: p.title, slug: p.slug, image: p.image, price: p.priceMin });
          setPicking(false);
        }}
      />
    </>
  );
}

/** The three layers stacked as the shop stacks them; tap a nail to place its dot. */
function DotBoard({ sky, woman, hand, dots, onChange }: { sky: Img | null; woman: Img | null; hand: Img; dots: Dot[]; onChange: (dots: Dot[]) => void }) {
  const [selected, setSelected] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ key: string; moved: boolean; x: number; y: number } | null>(null);

  function percentAt(clientX: number, clientY: number) {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    return { x: clamp(((clientX - r.left) / r.width) * 100), y: clamp(((clientY - r.top) / r.height) * 100) };
  }

  function onBoardClick(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    if (dots.length >= MAX_BANNER_DOTS) return;
    const p = percentAt(e.clientX, e.clientY);
    if (!p) return;
    const key = newId(8);
    onChange([...dots, { key, ...p }]);
    setSelected(key);
  }

  function onDotDown(e: PointerEvent<HTMLButtonElement>, key: string) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { key, moved: false, x: e.clientX, y: e.clientY };
  }

  function onDotMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.moved = true;
    const p = percentAt(e.clientX, e.clientY);
    if (!p) return;
    onChange(dots.map((x) => (x.key === d.key ? { ...x, ...p } : x)));
  }

  function onDotUp() {
    const d = drag.current;
    drag.current = null;
    if (d) setSelected(d.key);
  }

  function nudge(key: string, dx: number, dy: number) {
    onChange(dots.map((x) => (x.key === key ? { ...x, x: clamp(x.x + dx), y: clamp(x.y + dy) } : x)));
  }

  const layer = "pointer-events-none absolute inset-0 size-full object-cover";

  return (
    <div className="space-y-3">
      <div ref={box} onClick={onBoardClick} className="relative mx-auto aspect-[4/5] w-full max-w-[420px] cursor-crosshair touch-manipulation select-none overflow-hidden rounded-lg border border-line bg-raat">
        {/* eslint-disable-next-line @next/next/no-img-element -- straight from storage */}
        {sky && <img src={sky.url} alt="" draggable={false} className={layer} />}
        {/* eslint-disable-next-line @next/next/no-img-element -- straight from storage */}
        {woman && <img src={woman.url} alt="" draggable={false} className={layer} />}
        {/* eslint-disable-next-line @next/next/no-img-element -- straight from storage */}
        <img src={hand.url} alt="The hand picture. Tap a nail to place a dot of light." draggable={false} className={layer} />
        {dots.map((d, i) => (
          <button
            key={d.key}
            type="button"
            aria-label={`Dot ${i + 1}. Drag to move, or use the arrow keys.`}
            aria-pressed={selected === d.key}
            onPointerDown={(e) => onDotDown(e, d.key)}
            onPointerMove={onDotMove}
            onPointerUp={onDotUp}
            onPointerCancel={onDotUp}
            onKeyDown={(e) => {
              const step = e.shiftKey ? 5 : 0.5;
              const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
              const move = moves[e.key];
              if (!move) return;
              e.preventDefault();
              nudge(d.key, move[0], move[1]);
            }}
            onFocus={() => setSelected(d.key)}
            style={{ left: `${d.x}%`, top: `${d.y}%` }}
            className={cx("absolute grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none place-items-center rounded-full text-sona active:cursor-grabbing", selected === d.key && "bg-white/15 ring-2 ring-white")}
          >
            <Star size={selected === d.key ? 18 : 14} className="drop-shadow-[0_1px_2px_rgba(20,33,58,0.7)]" />
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-ink-muted">
          Tap each nail to place its dot of light. Drag a dot to move it. <span className="tnum">{dots.length}</span> of {MAX_BANNER_DOTS} placed.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="ghost"
            disabled={!selected || !dots.some((d) => d.key === selected)}
            onClick={() => {
              onChange(dots.filter((d) => d.key !== selected));
              setSelected(null);
            }}
          >
            Remove this dot
          </Button>
          <Button variant="ghost" disabled={dots.length === 0} onClick={() => onChange([])}>
            Clear dots
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Shows its child at a fixed design width, scaled down to fit the space there is. */
function PreviewFrame({ width, children }: { width: number; children: ReactNode }) {
  const wrap = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, height: 0 });

  useEffect(() => {
    const w = wrap.current;
    const i = inner.current;
    if (!w || !i) return;
    const measure = () => {
      const scale = Math.min(1, w.clientWidth / width);
      setFit({ scale, height: Math.round(i.offsetHeight * scale) });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(w);
    ro.observe(i);
    return () => ro.disconnect();
  }, [width]);

  return (
    <div ref={wrap} className="overflow-hidden rounded-lg border border-line bg-raat" style={{ height: fit.height || undefined }}>
      <div ref={inner} className="mx-auto" style={{ width, transform: `scale(${fit.scale})`, transformOrigin: "top left" }}>
        {children}
      </div>
    </div>
  );
}
