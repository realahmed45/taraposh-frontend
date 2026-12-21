"use client";

import { useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { Star } from "@/components/Logo";
import { Button } from "@/components/ui/Button";
import { Input, Notice, Select } from "@/components/ui/Field";
import { useToast } from "@/components/ui/Toast";
import { ImageField } from "@/components/admin/ImageField";
import { ProductPicker } from "@/components/admin/Pickers";
import { Badge, Card, Confirm, Empty, ListState, PageHeader, Thumb, Toggle } from "@/components/admin/ui";
import { call } from "@/lib/client";
import { cx, newId } from "@/lib/format";
import { useAction, useLoad } from "@/lib/admin/hooks";
import { imgBody } from "@/lib/admin/types";
import type { AdminProduct, Img } from "@/lib/admin/types";

const MAX_POINTS = 12;

interface LookPointApi {
  x: number;
  y: number;
  productId: string;
  variantId: string | null;
  product: { title: string; image?: string } | null;
}

interface LookApi {
  id: string;
  name: string;
  slug: string;
  image: Img;
  points: LookPointApi[];
  active: boolean;
  isHome: boolean;
  isDemo?: boolean;
}

interface Point {
  key: string;
  x: number;
  y: number;
  productId: string | null;
  variantId: string;
  title: string;
  image: string;
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n * 10) / 10));

export default function LooksPage() {
  const toast = useToast();
  const { data, loading, error, reload } = useLoad<{ looks: LookApi[] }>("/admin/catalog/looks");
  const [editing, setEditing] = useState<LookApi | "new" | null>(null);
  const looks = data?.looks ?? [];

  if (editing) {
    return (
      <LookEditor
        key={editing === "new" ? "new" : editing.id}
        initial={editing === "new" ? null : editing}
        onBack={() => setEditing(null)}
        onDone={(msg) => {
          setEditing(null);
          toast(msg);
          reload();
        }}
      />
    );
  }

  return (
    <>
      <PageHeader title="Looks" sub="A photo with points of light. Each point opens a piece." actions={<Button onClick={() => setEditing("new")}>Add look</Button>} />
      <ListState
        loading={loading}
        error={error}
        onRetry={reload}
        hasData={!!data}
        isEmpty={looks.length === 0}
        empty={<Empty action={<Button onClick={() => setEditing("new")}>Add look</Button>}>Your looks will appear here. Add one, then choose it for the home page.</Empty>}
      >
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {looks.map((l) => (
            <li key={l.id} className="overflow-hidden rounded-lg border border-line bg-white">
              <button type="button" onClick={() => setEditing(l)} className="block w-full text-left" aria-label={`Edit ${l.name}`}>
                <span className="block aspect-[4/5] bg-chaandi">
                  {/* eslint-disable-next-line @next/next/no-img-element -- straight from storage */}
                  <img src={l.image?.url} alt={l.image?.alt || ""} loading="lazy" className="size-full object-cover" />
                </span>
                <span className="block p-3">
                  <span className="block truncate font-semibold">{l.name}</span>
                  <span className="tnum block text-sm text-ink-muted">
                    {l.points.length} {l.points.length === 1 ? "point" : "points"}
                  </span>
                  <span className="mt-1.5 flex flex-wrap gap-1.5">
                    {l.isHome && <Badge tone="night">On the home page</Badge>}
                    {!l.active && <Badge tone="warning">Not shown</Badge>}
                    {l.isDemo && <Badge>Demo</Badge>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </ListState>
    </>
  );
}

function LookEditor({ initial, onBack, onDone }: { initial: LookApi | null; onBack: () => void; onDone: (message: string) => void }) {
  const isNew = !initial;
  const act = useAction();
  const [name, setName] = useState(initial?.name ?? "");
  const [image, setImage] = useState<Img | null>(initial?.image ?? null);
  const [active, setActive] = useState(initial?.active ?? true);
  const [isHome, setIsHome] = useState(initial?.isHome ?? false);
  const [points, setPoints] = useState<Point[]>(() =>
    (initial?.points ?? []).map((p) => ({
      key: newId(8),
      x: p.x,
      y: p.y,
      productId: String(p.productId),
      variantId: p.variantId ? String(p.variantId) : "",
      title: p.product?.title ?? "A piece that is no longer listed",
      image: p.product?.image ?? "",
    })),
  );
  const [selected, setSelected] = useState<string | null>(null);
  const [linking, setLinking] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ key: string; moved: boolean; x: number; y: number } | null>(null);

  function percentAt(clientX: number, clientY: number) {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width || !r.height) return null;
    return { x: clamp(((clientX - r.left) / r.width) * 100), y: clamp(((clientY - r.top) / r.height) * 100) };
  }

  function onPhotoClick(e: MouseEvent<HTMLDivElement>) {
    if ((e.target as HTMLElement).closest("button")) return;
    if (points.length >= MAX_POINTS) {
      setLocalError(`A look can hold up to ${MAX_POINTS} points.`);
      return;
    }
    const at = percentAt(e.clientX, e.clientY);
    if (!at) return;
    const key = newId(8);
    setLocalError(null);
    setPoints((s) => [...s, { key, ...at, productId: null, variantId: "", title: "", image: "" }]);
    setSelected(key);
    setLinking(key);
  }

  function onPointDown(e: PointerEvent<HTMLButtonElement>, key: string) {
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { key, moved: false, x: e.clientX, y: e.clientY };
  }

  function onPointMove(e: PointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return;
    d.moved = true;
    const at = percentAt(e.clientX, e.clientY);
    if (!at) return;
    setPoints((s) => s.map((p) => (p.key === d.key ? { ...p, ...at } : p)));
  }

  function onPointUp() {
    const d = drag.current;
    drag.current = null;
    if (d) setSelected(d.key);
  }

  function nudge(key: string, dx: number, dy: number) {
    setPoints((s) => s.map((p) => (p.key === key ? { ...p, x: clamp(p.x + dx), y: clamp(p.y + dy) } : p)));
  }

  function closePicker() {
    // A point that never got a piece is taken away again.
    setPoints((s) => s.filter((p) => p.key !== linking || p.productId));
    setLinking(null);
  }

  async function save() {
    setLocalError(null);
    if (!image) {
      setLocalError("Choose a photo for this look first.");
      return;
    }
    if (points.some((p) => !p.productId)) {
      setLocalError("Every point needs a piece. Link or remove the empty one.");
      return;
    }
    await act.run("save", async () => {
      const body = {
        name,
        image: imgBody(image),
        active,
        isHome,
        points: points.map((p) => ({ x: p.x, y: p.y, productId: p.productId, variantId: p.variantId || null })),
      };
      if (initial) await call(`/admin/catalog/looks/${initial.id}`, { method: "PUT", body });
      else await call("/admin/catalog/looks", { method: "POST", body });
      onDone(isNew ? "Look added" : "Changes saved");
    });
  }

  async function remove() {
    if (!initial) return;
    await act.run("delete", async () => {
      await call(`/admin/catalog/looks/${initial.id}`, { method: "DELETE" });
      onDone("Look deleted");
    });
  }

  return (
    <>
      <PageHeader
        title={initial?.name ?? "Add look"}
        actions={
          <button type="button" onClick={onBack} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-ink-muted hover:text-raat">
            Back to looks
          </button>
        }
      />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <div className="space-y-3">
          {image ? (
            <>
              <div ref={box} onClick={onPhotoClick} className="relative cursor-crosshair touch-manipulation select-none overflow-hidden rounded-lg border border-line bg-chaandi">
                {/* eslint-disable-next-line @next/next/no-img-element -- straight from storage */}
                <img src={image.url} alt="The look. Tap to place a point of light." draggable={false} className="block w-full" />
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
                  {points.length > 1 && (
                    <polyline points={points.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" className="stroke-sona" strokeWidth="1" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
                  )}
                </svg>
                {points.map((p, i) => (
                  <button
                    key={p.key}
                    type="button"
                    aria-label={`Point ${i + 1}${p.title ? `, ${p.title}` : ""}. Drag to move, or use the arrow keys.`}
                    aria-pressed={selected === p.key}
                    onPointerDown={(e) => onPointDown(e, p.key)}
                    onPointerMove={onPointMove}
                    onPointerUp={onPointUp}
                    onPointerCancel={onPointUp}
                    onKeyDown={(e) => {
                      const step = e.shiftKey ? 5 : 1;
                      const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
                      const move = moves[e.key];
                      if (!move) return;
                      e.preventDefault();
                      nudge(p.key, move[0], move[1]);
                    }}
                    onFocus={() => setSelected(p.key)}
                    style={{ left: `${p.x}%`, top: `${p.y}%` }}
                    className={cx(
                      "absolute grid size-11 -translate-x-1/2 -translate-y-1/2 cursor-grab touch-none place-items-center rounded-full text-sona active:cursor-grabbing",
                      selected === p.key && "bg-raat/40 ring-2 ring-white",
                    )}
                  >
                    <Star size={selected === p.key ? 22 : 18} className="drop-shadow-[0_1px_2px_rgba(20,33,58,0.7)]" />
                  </button>
                ))}
              </div>
              <p className="text-sm text-ink-muted">
                Tap the photo to place a point of light, then choose its piece. Drag a point to move it. <span className="tnum">{points.length}</span> of {MAX_POINTS} used.
              </p>
            </>
          ) : (
            <div className="rounded-lg border border-dashed border-line bg-white px-5 py-10 text-center text-ink-muted">Choose a photo, then tap on it to place each point of light.</div>
          )}
          <ImageField label="Photo" folder="looks" value={image} onChange={setImage} hint="A tall photo works best. Points stay where you placed them." />
        </div>

        <div className="space-y-5">
          <Card title="About this look">
            <div className="space-y-4">
              <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} error={act.fields.name} maxLength={80} required autoComplete="off" placeholder="e.g. Mehndi evening" />
              <Toggle label="Show this look in the shop" checked={active} onChange={setActive} />
              <Toggle label="Show on the home page" hint="Only one look can be on the home page. Choosing this one replaces the other." checked={isHome} onChange={setIsHome} />
            </div>
          </Card>

          <Card title="Points of light" pad={false}>
            {points.length === 0 ? (
              <p className="px-4 py-6 text-center text-ink-muted">No points yet. Tap the photo to place the first one.</p>
            ) : (
              <ul className="divide-y divide-line">
                {points.map((p, i) => (
                  <li key={p.key} className={cx("space-y-2 px-3 py-3", selected === p.key && "bg-chaandi/60")}>
                    <div className="flex items-center gap-3">
                      <button type="button" onClick={() => setSelected(p.key)} aria-label={`Show point ${i + 1} on the photo`} className="tnum grid size-11 shrink-0 place-items-center rounded-full border border-line bg-white font-semibold">
                        {i + 1}
                      </button>
                      <Thumb src={p.image} size={32} />
                      <p className="min-w-0 flex-1 truncate text-[15px]">{p.productId ? p.title : <span className="text-warning">No piece chosen yet</span>}</p>
                    </div>
                    {p.productId && <PointVariant productId={p.productId} value={p.variantId} onChange={(variantId) => setPoints((s) => s.map((x) => (x.key === p.key ? { ...x, variantId } : x)))} />}
                    <div className="flex flex-wrap gap-2">
                      <Button variant="secondary" onClick={() => setLinking(p.key)}>
                        {p.productId ? "Change piece" : "Choose piece"}
                      </Button>
                      <Button variant="ghost" onClick={() => setPoints((s) => s.filter((x) => x.key !== p.key))}>
                        Remove point
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          {(localError || act.error) && <Notice tone="error">{localError ?? act.error}</Notice>}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {initial ? (
              <Button variant="danger" disabled={!!act.busy} onClick={() => { act.clear(); setConfirming(true); }}>
                Delete look
              </Button>
            ) : (
              <span />
            )}
            <Button size="lg" loading={act.busy === "save"} loadingText="Saving…" onClick={() => void save()}>
              {isNew ? "Save look" : "Save changes"}
            </Button>
          </div>
        </div>
      </div>

      <ProductPicker
        open={linking !== null}
        onClose={closePicker}
        title="Choose the piece for this point"
        onPick={(prod) => {
          setPoints((s) => s.map((p) => (p.key === linking ? { ...p, productId: prod.id, variantId: "", title: prod.title, image: prod.image } : p)));
          setLinking(null);
        }}
      />

      <Confirm
        open={confirming}
        onClose={() => {
          act.clear();
          setConfirming(false);
        }}
        onConfirm={() => void remove()}
        title={`Delete ${initial?.name ?? "this look"}?`}
        confirmLabel="Delete look"
        loading={act.busy === "delete"}
        error={confirming ? act.error : null}
      >
        <p>The photo and its points go away. The pieces are not touched.</p>
        {initial?.isHome && <p className="text-ink-muted">This look is on the home page. The home page will have no look until you choose another.</p>}
      </Confirm>
    </>
  );
}

/** Optional: point at one exact variant of the piece. */
function PointVariant({ productId, value, onChange }: { productId: string; value: string; onChange: (variantId: string) => void }) {
  const { data } = useLoad<AdminProduct>(`/admin/catalog/products/${productId}`);
  const variants = data?.variants ?? [];
  if (variants.length < 2) return null;
  return (
    <Select label="Variant" value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Any variant</option>
      {variants.map((v) => (
        <option key={v._id} value={String(v._id)}>
          {v.label || v.sku}
        </option>
      ))}
    </Select>
  );
}
