import type { ColumnDef, RapRow, MediaAttachment, Preparer } from "./types";
import { isPerCaratColumn, isTotalColumn, isSizeColumn } from "./columnMatchers";

export type Layout = "auto" | "diamond" | "jewelry" | "general";
export interface Proposal {
  columns: ColumnDef[];
  allColumns?: ColumnDef[];
  rows: RapRow[];
  preparedFor: string;
  request: string;
  preparer: Preparer;
  createdAt: string;
  layout?: Layout;
  mediaByRowIndex?: Record<string, MediaAttachment>;
}
export const compact = (s: string) => s.toLowerCase().replace(/[^a-z0-9#]/g, "");
const names: Record<string, string[]> = {
  id: [
    "stockid",
    "stock",
    "stock#",
    "stockno",
    "stocknumber",
    "vendorstocknumber",
    "vendorstock#",
    "lotid",
    "lot",
    "lotnumber",
    "lotno",
    "lot#",
    "style",
    "stylenumber",
    "styleno",
    "style#",
    "styleid",
    "item#",
    "sku",
  ],
  category: ["category", "jewelrytype", "jewelrycategory", "producttype"],
  metal: ["metal", "metalcolor", "metaltype"],
  cttw: [
    "cttw",
    "ctw",
    "totalcaratweight",
    "totaldiamondweight",
    "totalctwt",
    "totalcttw",
    "tcw",
    "totalweight",
  ],
  shape: ["shape", "diamondshape", "shapename"],
  color: ["color", "colour", "diamondcolor"],
  clarity: ["clarity", "diamondclarity"],
  quality: ["colorclarity", "diamondquality", "quality"],
  measurements: [
    "measurement",
    "measurements",
    "measurementsmm",
    "measurementmm",
    "dimensions",
    "dimensionsmm",
    "meas",
  ],
  ratio: ["ratio", "lw", "lwratio", "lengthwidthratio"],
  lab: ["lab", "laboratory", "gradinglab", "certifyinglab"],
  cut: ["cut", "cutgrade", "interchangecutgrade"],
  pol: ["pol", "polish", "interchangepolish"],
  sym: ["sym", "symm", "symmetry", "interchangesymmetry"],
  fluo: ["fluo", "fluor", "fl", "fluorescence", "fluorescenceintensity", "fluorescencecolorintensity"],
  video: [
    "video",
    "videolink",
    "videourl",
    "video360",
    "360",
    "360video",
    "360videolink",
    "360videourl",
    "360link",
    "v360",
    "cutwise",
    "cutwiselink",
    "videolinks",
    "movie",
    "movieurl",
    "imagevideo",
  ],
  image: ["image", "imagelink", "imageurl", "photolink", "photourl", "pictureurl"],
};
const lookup = new Map(
  Object.entries(names).flatMap(([key, aliases]) => aliases.map((a) => [a, key] as const)),
);
export function role(col: ColumnDef) {
  for (const s of [col.key, col.label]) {
    if (isPerCaratColumn(s)) return "per";
    if (isTotalColumn(s)) return "total";
    const k = lookup.get(compact(s));
    if (k) return k;
    if (isSizeColumn(s)) return "weight";
  }
  return "";
}
export type Item = {
  fields: Record<string, string>;
  extras: [string, string][];
  jewelry: boolean;
  index: number;
};
export function itemFor(
  columns: ColumnDef[],
  row: RapRow,
  index: number,
  layout: Layout = "auto",
  roles?: string[],
): Item {
  const fields: Record<string, string> = {},
    extras: [string, string][] = [];
  for (const [position, c] of columns.entries()) {
    const v = String(row[c.key] ?? "").trim();
    if (!v) continue;
    const k = roles?.[position] ?? role(c);
    if (k && !fields[k]) fields[k] = v;
    else if (k !== "video" && k !== "image") extras.push([c.label, v]);
  }
  const jewelry =
    layout === "jewelry" ||
    (layout === "auto" && !!(fields.category || fields.metal || (fields.cttw && !fields.shape)));
  if (fields.cttw) {
    if (fields.weight) extras.unshift(["Weight", fields.weight]);
    fields.weight = fields.cttw;
  }
  return { index, fields, extras, jewelry };
}
export function numeric(v: string = "") {
  const s = v.replace(/[$,]/g, "").trim();
  return /^(?:\d+\.?\d*|\.\d+)(?:\s*(?:ct(?:s|tw|w)?|carats?))?$/i.test(s) ? Number.parseFloat(s) : null;
}
export function cardWeight(value: string, totalWeight: boolean) {
  const weight = numeric(value);
  if (weight === null || /[a-z]/i.test(value)) {
    return value.replace(/(\d)\s*ct\b/gi, "$1 ct");
  }
  const amount = weight.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return amount + (totalWeight ? " CTTW" : " ct");
}
export function money(v: string) {
  const n = numeric(v);
  return n === null
    ? v
    : n.toLocaleString("en-US", {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
      });
}
export function ordered(items: Item[], sort: string) {
  if (!sort) return items;
  const [key, d] = sort.split("-");
  const val = (i: Item) => numeric(i.fields[key]?.split(/\s*[-–—]\s*/)[0]);
  return [...items].sort((a, b) => {
    const x = val(a),
      y = val(b);
    return x === null ? Number(y !== null) : y === null ? -1 : (x - y) * (d === "desc" ? -1 : 1);
  });
}
export function webLink(s: string = "") {
  try {
    const u = new URL(s.trim());
    if (["https:", "http:"].includes(u.protocol) && !u.username && !u.password) return u.href;
  } catch {}
  return "";
}
const viewers = [
  "d360.tech",
  "v360.in",
  "v360.diamonds",
  "cutwise.com",
  "diamondselections.com",
  "jaykar.co.in",
  "gem360.in",
  "360view.link",
  "gemview.online",
  "diamonds360.in",
  "diamond-video.live",
  "blissvideos.com",
  "s360.services",
  "agensolution.in",
  "agensolution.co.in",
  "shivagems.co.in",
  "gurudiam.com",
  "view-360.cloud",
  "vision360.in",
  "loupe360.com",
  "diaview.in",
];
function diamondAssetId(u: URL) {
  const id = u.searchParams.get("idv");
  return u.hostname === "photo.diamondasset.in" &&
    u.pathname === "/photo/Video.jsp" &&
    u.searchParams.get("v") === "6" &&
    id &&
    /^\d+$/.test(id)
    ? id
    : "";
}

export function viewerLayout(src: string) {
  const u = new URL(src);
  const video = u.hash.match(/^#\/diamondv360player\/([a-zA-Z0-9_-]+)(?:\?|$)/);
  if (u.hostname === "share.diamondselections.com" && video) {
    return { src, width: 408, height: 456, firstFrame: "https://v360.rapaport.com/" + video[1] + "/1.webp" };
  }
  const id = diamondAssetId(u);
  if (id) {
    // Embed the same inner viewer as Video.jsp without the fixed 800px wrapper.
    return {
      src: "https://photo.diamondasset.in/photo/NewViewer/Vision360.html?d=" + id + "&v=6&zoomslide=1&btn=0",
      width: 500,
      height: 512,
      metadata: "https://photo.diamondasset.in:8080/imaged/imaged/" + id + "/0.json",
    };
  }
  return { src, width: 480, height: 480 };
}

export function videoSource(input: string) {
  let url = webLink(input);
  if (!url) return { url: "", embed: "", still: "", direct: false };
  const u = new URL(url);
  const path = u.pathname,
    host = u.hostname;
  const still = /\.(jpg|png|jpeg|webp|gif|avif)$/i.test(path) ? url : "";
  const id = path.match(/\/imaged\/([^/]+)\/still\.jpg$/i)?.[1];
  if (id && (host === "d360.tech" || host === "media.d360.us")) url = "https://d360.tech/aview.html?d=" + id;
  else if (id && host === "video.gurudiam.com") url = "https://video.gurudiam.com/video.html?d=" + id;
  else if (id && host === "data1.360view.link") url = "https://workshop.360view.link/view/" + id;
  else if (still) return { url: "", still, embed: "", direct: false };
  const direct = /\.(mp4|webm|m4v|mov|ogv)$/i.test(path);
  const embed =
    !direct &&
    u.protocol === "https:" &&
    (diamondAssetId(u) || viewers.some((v) => host === v || host.endsWith("." + v)))
      ? url
      : "";
  return { url, embed, still, direct };
}
export function summary(p: Proposal, slug: string) {
  const roles = p.columns.map(role);
  const items = p.rows.map((r, i) => itemFor(p.columns, r, i, p.layout, roles));
  return {
    slug,
    customer: String(p.preparedFor ?? "").trim(),
    request: String(p.request ?? ""),
    by: String(p.preparer?.name ?? ""),
    date: p.createdAt,
    items: items.map(({ fields: f, jewelry }) => ({
      id: f.id || "",
      shape: f.shape || "",
      weight: numeric(f.weight),
      price: numeric(f.total),
      jewelry,
    })),
  };
}
export type Summary = ReturnType<typeof summary>;
export const customerKey = (s: string) => s.trim().replace(/\s+/g, " ").toLowerCase();
