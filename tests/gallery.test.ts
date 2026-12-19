import test from "node:test";
import assert from "node:assert/strict";
import * as XLSX from "xlsx";
import { parseRapnetFile } from "../src/lib/parseFile";
import {
  cardWeight,
  viewerLayout,
  itemFor,
  ordered,
  videoSource,
  summary,
  customerKey,
  type Proposal,
} from "../src/lib/catalog";
import { publicProposal } from "../functions/api/outputs/[slug]";
import { getRequestColumns, getStoneSummary } from "../src/lib/proposalRequests";
import { buildRowIndexByMediaId } from "../src/lib/mediaMatching";
const cols = (names: string[]) => names.map((key) => ({ key, label: key }));
test("variable columns preserve measurements, grades, nonstandard extras and blank values", () => {
  const row = {
    "Lot #": "000812",
    Measurements: "10 x 8",
    Color: "Fancy Intense Pink",
    Ratio: "1.25",
    Pol: "EX",
    Fluo: "",
    Origin: "Earth",
  };
  const item = itemFor(cols(Object.keys(row)), row, 0);
  assert.equal(item.fields.id, "000812");
  assert.equal(item.fields.measurements, row.Measurements);
  assert.equal(item.fields.color, row.Color);
  assert.equal(item.fields.fluo, undefined);
  assert.deepEqual(item.extras, [["Origin", "Earth"]]);
  assert.equal(buildRowIndexByMediaId(Object.keys(row), [row]).get("000812"), 0);
  assert.equal(getStoneSummary(row, getRequestColumns(cols(Object.keys(row)), [row])).styleNumber, "000812");
});
test("numeric sorting keeps row identity, missing last, uses CTTW and low end for ranges", () => {
  const items = ["$12,500", "$900 - $999", "", "$4,000"].map((v, i) =>
    itemFor(
      cols(["Style #", "CTTW", "Metal", "Total Price"]),
      { "Style #": "R" + i, CTTW: "" + (i + 1), Metal: "14KW", "Total Price": v },
      i,
    ),
  );
  assert.ok(items[0].jewelry);
  assert.deepEqual(
    ordered(items, "total-asc").map((i) => i.index),
    [1, 3, 0, 2],
  );
  assert.deepEqual(
    ordered(items, "total-desc").map((i) => i.index),
    [0, 3, 1, 2],
  );
  assert.deepEqual(
    ordered(items, "weight-desc").map((i) => i.index),
    [3, 2, 1, 0],
  );
  assert.equal(items[0].fields.id, "R0");
});
test("media URL classification preserves viewer query and hash and excludes active schemes", () => {
  for (const u of [
    "https://d360.tech/aview.html?d=test",
    "https://share.diamondselections.com/d#/diamondv360player/123",
    "https://widget.cutwise.com/video/1",
    "https://v360.in/movie/abc",
    "https://ds-360.jaykar.co.in/ds_360.php?q=EX==",
  ])
    assert.equal(videoSource(u).embed, u);
  assert.equal(videoSource("javascript:alert(1)").url, "");
  assert.equal(videoSource("https://v360.in.bad.example/").embed, "");
  assert.ok(videoSource("https://other.example/film.mp4?key=1").direct);
  assert.equal(
    videoSource("https://d360.tech/imaged/ABC/still.jpg").embed,
    "https://d360.tech/aview.html?d=ABC",
  );
});
test("xlsx media hyperlink behind a caption and ordinary text", async () => {
  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet([
    ["Stock ID", "Video Link"],
    ["001", "Click here"],
    ["002", "https://d360.tech/view.html?d=A"],
  ]);
  ws.B2.l = { Target: "https://example.org/1.mp4" };
  XLSX.utils.book_append_sheet(wb, ws, "Inventory");
  const { rows } = await parseRapnetFile(
    new File([XLSX.write(wb, { type: "array", bookType: "xlsx" })], "inventory.xlsx"),
  );
  assert.equal(rows[0]["Video Link"], ws.B2.l.Target);
  assert.equal(rows[1]["Video Link"], ws.B3.v);
});
test("legacy records hide internal data and preserve original slug, visible labels, pricing and customer grouping", () => {
  const p = {
    columns: cols(["Stock ID", "Total"]),
    allColumns: cols(["Cost"]),
    preparedFor: " ABC   Jewelers ",
    rows: [
      { "Stock ID": "1", Total: "$123.45", Cost: "80" },
      { "Stock ID": "2", Total: "$80 - $120" },
    ],
    mediaByRowIndex: { "0": { mediaType: "image", fileName: "supplier-secret.png" } },
  } as unknown as Proposal;
  const pub = publicProposal(p, "OLD12345");
  assert.doesNotMatch(JSON.stringify(pub), /Cost|supplier-secret|allColumns/);
  assert.equal(pub.mediaByRowIndex[0].dataUrl, "/api/outputs/OLD12345?media=0");
  const s = summary(p, "OLD12345");
  assert.equal(customerKey(s.customer), "abc jewelers");
  assert.deepEqual(
    s.items.map((i) => i.price),
    [123.45, null],
  );
});

test("converts supported supplier still paths without inventing links for unrelated photos", () => {
  assert.equal(
    videoSource("https://video.gurudiam.com/imaged/A-2/still.jpg").embed,
    "https://video.gurudiam.com/video.html?d=A-2",
  );
  assert.equal(
    videoSource("https://data1.360view.link/data/1/imaged/B-8/still.jpg").embed,
    "https://workshop.360view.link/view/B-8",
  );
  assert.equal(videoSource("https://example.com/photo.jpg").url, "");
});

test("card weights use lowercase ct and preserve jewelry totals", () => {
  assert.equal(cardWeight("1.5", false), "1.50 ct");
  assert.equal(cardWeight("1.50 CT", false), "1.50 ct");
  assert.equal(cardWeight("1.50CT", false), "1.50 ct");
  assert.equal(cardWeight("3.25 CTTW", true), "3.25 CTTW");
  assert.equal(cardWeight("3", true), "3.00 CTTW");
});

test("supplier viewers retain the original link and only use recognized media paths", () => {
  const share = "https://share.diamondselections.com/d#/diamondv360player/123_456";
  const layout = viewerLayout(share);
  assert.equal(layout.src, share);
  assert.equal(layout.firstFrame, "https://v360.rapaport.com/123_456/1.webp");
  assert.equal(viewerLayout(share + "%2Funsafe").firstFrame, undefined);
  const original = "https://photo.diamondasset.in/photo/Video.jsp?idv=123456&v=6";
  const source = videoSource(original);
  assert.equal(source.url, original);
  assert.equal(source.embed, original);
  assert.equal(
    viewerLayout(source.embed).src,
    "https://photo.diamondasset.in/photo/NewViewer/Vision360.html?d=123456&v=6&zoomslide=1&btn=0",
  );
  assert.equal(videoSource(original.replace("123456", "unknown")).embed, "");
  assert.equal(videoSource(original.replace(".in/", ".in.example/")).embed, "");
  assert.equal(videoSource(original.replace("https:", "http:")).embed, "");
  assert.equal(
    viewerLayout("https://d360.tech/aview.html?d=abc").width,
    viewerLayout("https://d360.tech/aview.html?d=abc").height,
  );
});
