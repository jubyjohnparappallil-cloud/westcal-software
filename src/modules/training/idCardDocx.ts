import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ServerResponse } from "node:http";
import JSZip from "jszip";
import PDFDocument from "pdfkit";
import QRCode from "qrcode";
import { certificateSlots, formatCertDate } from "./certificateTemplate.js";
import {
  BLUE,
  BODY,
  CONTACT,
  FOOTER,
  GOLD,
  INK,
  PAGE_H,
  PAGE_W,
  cardCourseText,
  fittedSize,
  layoutField,
  u,
  useFace,
  type OldCardFit,
} from "./oldIdCard.js";
import type { TrainingCertificate, TrainingJob } from "./training.js";

const UI = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "ui");
const LOGO = join(UI, "logo.jpg");
const NEW_ART = join(UI, "id-card-blank.png");

export type IdCardDocxKind = "new" | "old" | "previous";
export type IdCardDocxFit = "same" | "shrink";

const W_NS = [
  'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"',
  'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"',
  'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',
  'xmlns:v="urn:schemas-microsoft-com:vml"',
  'xmlns:o="urn:schemas-microsoft-com:office:office"',
  'xmlns:w10="urn:schemas-microsoft-com:office:word"',
].join(" ");

function xmlEscape(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function tw(pt: number): number {
  return Math.round(pt * 20);
}

function emu(pt: number): number {
  return Math.round(pt * 12700);
}

function hp(pt: number): number {
  return Math.max(2, Math.round(pt * 2));
}

function dataUrlBuffer(dataUrl: string): Buffer {
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(",") + 1), "base64");
}

function imageKind(buf: Buffer): { ext: string; type: string } {
  if (buf[0] === 0x89 && buf[1] === 0x50) return { ext: "png", type: "image/png" };
  return { ext: "jpg", type: "image/jpeg" };
}

type Media = { id: string; file: string; buf: Buffer };

function measurePdf(width: number, height: number): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: [width, height], margin: 0 });
  doc.on("data", () => {});
  return doc;
}

function paraXml(text: string, pt: number, color: string, bold = true, align = "left"): string {
  const hex = color.replace("#", "");
  return `<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="${Math.round(pt * 20)}" w:lineRule="exact"/><w:jc w:val="${align}"/></w:pPr><w:r><w:rPr>${bold ? "<w:b/>" : ""}<w:color w:val="${hex}"/><w:sz w:val="${hp(pt)}"/><w:szCs w:val="${hp(pt)}"/><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:noProof/></w:rPr><w:t xml:space="preserve">${xmlEscape(text)}</w:t></w:r></w:p>`;
}

let shapeSeq = 1025;
function shapeId(): string {
  const id = `_x0000_s${shapeSeq}`;
  shapeSeq += 1;
  return id;
}

function vmlStyle(x: number, y: number, w: number, h: number, z: number): string {
  return `position:absolute;margin-left:${x.toFixed(2)}pt;margin-top:${y.toFixed(2)}pt;width:${Math.max(1, w).toFixed(2)}pt;height:${Math.max(1, h).toFixed(2)}pt;z-index:${z};mso-width-relative:page;mso-height-relative:page;mso-position-horizontal-relative:page;mso-position-vertical-relative:page`;
}

function vmlRect(x: number, y: number, w: number, h: number, fill: string, stroke?: string, strokePt = 1): string {
  const strokeAttr = stroke
    ? `filled="f" strokecolor="${stroke}" strokeweight="${strokePt.toFixed(2)}pt"`
    : `fillcolor="${fill}" stroked="f"`;
  return `<v:rect id="${shapeId()}" style="${vmlStyle(x, y, w, h, 1)}" ${strokeAttr}/>`;
}

function vmlRoundRect(x: number, y: number, w: number, h: number, fill: string, radius: number): string {
  const pct = Math.max(1, Math.round((radius / Math.min(w, h)) * 100));
  return `<v:roundrect id="${shapeId()}" style="${vmlStyle(x, y, w, h, 1)}" arcsize="${pct}%" fillcolor="${fill}" stroked="f"/>`;
}

function vmlText(
  x: number,
  y: number,
  w: number,
  h: number,
  lines: string[],
  pt: number,
  color: string,
  bold = true,
  align = "left",
): string {
  const paras = lines.map((line) => paraXml(line, pt, color, bold, align)).join("");
  return `<v:shape id="${shapeId()}" type="#_x0000_t202" style="${vmlStyle(x, y, w, h, 4)}" filled="f" stroked="f"><v:textbox inset="0,0,0,0"><w:txbxContent>${paras}</w:txbxContent></v:textbox></v:shape>`;
}

function pictureXml(
  id: number,
  name: string,
  rId: string,
  xPt: number,
  yPt: number,
  wPt: number,
  hPt: number,
  behind = false,
): string {
  const x = emu(xPt);
  const y = emu(yPt);
  const cx = emu(wPt);
  const cy = emu(hPt);
  return `<w:r><w:rPr><w:noProof/></w:rPr><w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="${behind ? 0 : 251658240}" behindDoc="${behind ? 1 : 0}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>${x}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>${y}</wp:posOffset></wp:positionV><wp:extent cx="${cx}" cy="${cy}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="${id}" name="${xmlEscape(name)}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="${xmlEscape(name)}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${rId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:anchor></w:drawing></w:r>`;
}

async function packDocx(pageWpt: number, pageHpt: number, pictures: string, vml: string, media: Media[]): Promise<Buffer> {
  const zip = new JSZip();
  zip.file(
    "[Content_Types].xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="jpeg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`,
  );
  zip.file(
    "_rels/.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`,
  );
  zip.file(
    "word/_rels/document.xml.rels",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${media
      .map(
        (item) =>
          `<Relationship Id="${item.id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/${item.file}"/>`,
      )
      .join("")}</Relationships>`,
  );
  for (const item of media) zip.file(`word/media/${item.file}`, item.buf);
  const shapetype =
    `<v:shapetype id="_x0000_t202" coordsize="21600,21600" o:spt="202" path="m,l,21600r21600,l21600,xe"><v:stroke joinstyle="miter"/><v:path gradientshapeok="t" o:connecttype="rect"/></v:shapetype>`;
  zip.file(
    "word/document.xml",
    `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W_NS}><w:body><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr><w:r><w:pict>${shapetype}${vml}</w:pict></w:r>${pictures}</w:p><w:sectPr><w:pgSz w:w="${tw(pageWpt)}" w:h="${tw(pageHpt)}"/><w:pgMar w:top="0" w:right="0" w:bottom="0" w:left="0" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`,
  );
  return zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" });
}

function photoBuffer(job: TrainingJob, certificate: TrainingCertificate, includeIdCard: boolean): Buffer | null {
  const trainee = job.attendees.find((item) => item.id === certificate.attendeeId);
  const src = [
    trainee?.photoDataUrl,
    trainee?.extraPhotoDataUrl,
    includeIdCard ? trainee?.idCardDataUrl : "",
  ].find((item) => String(item || "").startsWith("data:image/"));
  if (!src) return null;
  try {
    return dataUrlBuffer(src);
  } catch {
    return null;
  }
}

async function qrBuffer(verifyUrl?: string): Promise<Buffer | null> {
  if (!verifyUrl) return null;
  return QRCode.toBuffer(verifyUrl, {
    errorCorrectionLevel: "M",
    margin: 1,
    width: 280,
    color: { dark: "#000000", light: "#ffffff" },
  });
}

function addPic(
  media: Media[],
  pictures: string[],
  name: string,
  buf: Buffer,
  x: number,
  y: number,
  w: number,
  h: number,
  behind = false,
): void {
  const kind = imageKind(buf);
  const idNum = media.length + 1;
  const id = `rId${idNum}`;
  const file = `${name}.${kind.ext}`;
  media.push({ id, file, buf });
  pictures.push(pictureXml(idNum, file, id, x, y, w, h, behind));
}

async function buildNewCardDocx(
  job: TrainingJob,
  certificate: TrainingCertificate,
  verifyUrl: string | undefined,
  fit: IdCardDocxFit,
): Promise<Buffer> {
  shapeSeq = 1025;
  const s = certificateSlots(certificate, job);
  const W = 465;
  const H = 293;
  const shrink = fit === "shrink";
  const meas = measurePdf(W, H);
  const media: Media[] = [];
  const pictures: string[] = [];
  try {
    addPic(media, pictures, "bg", await readFile(NEW_ART), 0, 0, W, H, true);
  } catch {
    /* blank art optional */
  }
  try {
    addPic(media, pictures, "logo", await readFile(LOGO), 262, 4, 172, 62);
  } catch {
    /* logo optional */
  }
  const photo = photoBuffer(job, certificate, false);
  const qr = await qrBuffer(verifyUrl);
  const photoX = 362;
  const photoY = 168;
  const photoW = 68;
  const photoH = 82;
  const goldW = 9;
  if (qr) addPic(media, pictures, "qr", qr, 120, 232, 36, 36);
  if (photo) addPic(media, pictures, "photo", photo, photoX, photoY, photoW, photoH);

  const whiteLeft = 108;
  const textLeft = whiteLeft;
  const textRight = photoX - 12;
  const labelX = textLeft;
  const valueX = textLeft + 108;
  const valueW = textRight - valueX;
  const nameW = textRight - textLeft;
  const addressLines = [
    "Westcal Instrumentation and Calibration Services LLC",
    "Morocco Cluster, International City, Dubai, UAE",
    "+971 56 665 4326 · +971 4 576 2773 · training@westcal.ae",
  ];
  meas.font("Helvetica-Bold");
  let addrSize = 6.8;
  const widest = addressLines.reduce((a, b) => (a.length >= b.length ? a : b));
  while (addrSize > 6 && meas.fontSize(addrSize).widthOfString(widest) > 230) addrSize -= 0.15;
  const addrLineH = addrSize + 1.2;
  const name = (s.name || "").toUpperCase();
  let nameSize = shrink ? 11 : 13;
  const nameFloor = shrink ? 9 : 8;
  while (nameSize > nameFloor && meas.fontSize(nameSize).heightOfString(name, { width: nameW, align: "left" }) > nameSize * 2.5) {
    nameSize -= 0.25;
  }
  const nameY = 72;
  const nameHeight = meas.fontSize(nameSize).heightOfString(name, { width: nameW, align: "left" }) + 2;
  const trade = String(s.course || "")
    .trim()
    .replace(/,/g, ", ")
    .replace(/\//g, "/ ")
    .replace(/\s+/g, " ");
  let tradeSize = shrink ? 9 : 11;
  const maxTradeH = 34;
  const tradeFloor = shrink ? 7.5 : 6.5;
  while (tradeSize > tradeFloor && meas.fontSize(tradeSize).heightOfString(trade, { width: nameW }) > maxTradeH) {
    tradeSize -= 0.25;
  }
  const tradeY = nameY + nameHeight + 3;
  const tradeH = Math.min(maxTradeH, meas.fontSize(tradeSize).heightOfString(trade, { width: nameW }) + 2);
  const rows: Array<[string, string]> = [
    ["Employed by", s.company],
    ["Training Date", formatCertDate(s.trainingDate)],
    ["Expires On", formatCertDate(s.expiresOn)],
    ["Certificate No", s.certificateNo || ""],
  ];
  const labelSize = shrink ? 9 : 10;
  const colonW = 10;
  let y = tradeY + tradeH + 8;
  const detailBottom = 228;
  const rowGap = 14;
  const placed: Array<{ label: string; value: string; y: number; rowH: number; wrap: boolean }> = [];
  for (const [label, value] of rows) {
    meas.font("Helvetica-Bold").fontSize(labelSize);
    let lines = 1;
    if (meas.widthOfString(value) > valueW) lines = 2;
    const rowH = lines === 2 ? Math.min(26, meas.heightOfString(value, { width: valueW }) + 1) : 12;
    if (y + rowH > detailBottom) {
      if (label === "Employed by") continue;
      y = Math.min(y, detailBottom - rowH);
    }
    placed.push({ label, value, y, rowH, wrap: lines === 2 });
    y += lines === 2 ? Math.max(rowGap, rowH + 2) : rowGap;
  }
  meas.end();

  const vml = [
    vmlRect(W - 20, 0, 11, H, "#FFFFFF"),
    vmlRect(240, photoY - 4, W - goldW - 240, H - (photoY - 4), "#FFFFFF"),
    vmlRect(W - goldW, 0, goldW, H, "#E1A730"),
    vmlRect(photoX - 2, photoY - 2, photoW + 4, photoH + 4, "#FFFFFF"),
    vmlRect(photoX, photoY, photoW, photoH, "#FFFFFF", "#E1A730", 1.8),
    ...addressLines.map((line, i) => vmlText(whiteLeft, 10 + i * addrLineH, 230, addrLineH, [line], addrSize, "#3A4654")),
    vmlText(textLeft, nameY, nameW, nameHeight, [name], nameSize, "#0B2D5C"),
    vmlText(textLeft, tradeY, nameW, tradeH, [trade], tradeSize, "#1E4B8F"),
    ...placed.flatMap((row) => [
      vmlText(labelX, row.y, valueX - labelX - colonW, 14, [row.label], labelSize, "#5A6874"),
      vmlText(valueX - colonW, row.y, colonW, 14, [":"], labelSize, "#5A6874"),
      vmlText(valueX, row.y, valueW, row.rowH, [row.value], labelSize, "#152238"),
    ]),
  ].join("");
  return packDocx(W, H, pictures.join(""), vml, media);
}

async function buildOldCardDocx(
  job: TrainingJob,
  certificate: TrainingCertificate,
  verifyUrl: string | undefined,
  fit: IdCardDocxFit,
  previous: boolean,
): Promise<Buffer> {
  shapeSeq = 1025;
  const s = certificateSlots(certificate, job);
  const trainee = job.attendees.find((item) => item.id === certificate.attendeeId);
  const meas = measurePdf(PAGE_W, PAGE_H);
  const media: Media[] = [];
  const pictures: string[] = [];
  try {
    addPic(media, pictures, "logo", await readFile(LOGO), u(548), u(10), u(150), u(96));
  } catch {
    /* logo optional */
  }
  const photoW = previous ? u(102) : u(126);
  const photoH = previous ? u(118) : u(146);
  const photoX = previous ? u(637) : u(743) - photoW;
  const photoY = previous ? u(218) : u(337) - photoH;
  const qrSize = u(62);
  const qrX = photoX - qrSize - (previous ? u(14) : u(100));
  const qrY = photoY + photoH - qrSize;
  const qr = await qrBuffer(verifyUrl);
  const photo = photoBuffer(job, certificate, true);
  if (qr) addPic(media, pictures, "qr", qr, qrX, qrY, qrSize, qrSize);
  if (photo) addPic(media, pictures, "photo", photo, photoX, photoY, photoW, photoH);

  const company = String(trainee?.company || certificate.company || s.company || job.customerName || "")
    .trim()
    .toUpperCase();
  const rows: Array<[string, string]> = [
    ["Name:", (s.name || "").toUpperCase()],
    ["Company:", company],
    ["Course:", cardCourseText(s.course)],
    ["Training Date:", formatCertDate(s.trainingDate)],
    ["Expires On:", formatCertDate(s.expiresOn)],
    ["Certificate No:", s.certificateNo || ""],
  ];
  const tops = [155, 194, 225, 254, 283, 312];
  const nameTop = u(tops[0]);
  const labelX = u(28);
  const valueX = u(210);
  const footerLimit = u(332);
  const fitMode: OldCardFit = fit === "shrink" ? "shrink" : "same";
  let shift = 0;
  const placed = rows.map(([label, value], i) => {
    const base = u(tops[i]);
    const y = base + shift;
    const overlapsQr = previous
      ? Boolean(qr) && (i >= 2 || y + BODY > qrY)
      : Boolean(qr) && y + BODY > qrY - u(4);
    const maxW = (overlapsQr ? qrX : photoX) - valueX - u(6);
    const layout = layoutField(meas, value, maxW, fitMode);
    const blockH =
      layout.lines.length <= 1 ? layout.size : (layout.lines.length - 1) * layout.lineGap + layout.size;
    if (i < rows.length - 1) {
      const naturalGap = u(tops[i + 1]) - base;
      const need = blockH + u(3);
      if (need > naturalGap) shift += need - naturalGap;
    }
    return { label, y, ...layout, maxW, blockH };
  });
  const last = placed[placed.length - 1];
  const overflow = last.y + last.blockH - footerLimit;
  const maxUp = Math.max(0, placed[0].y - nameTop);
  const shiftUp = overflow > 0 ? Math.min(overflow, maxUp) : 0;

  const contacts = [
    "T: +9714 576 2773",
    "M: +971 56 665 4326",
    "E: training@westcal.ae",
    "W: www.westcal.ae",
  ];
  const footerLines = [
    "WESTCAL INSTRUMENTATION AND CALIBRATION SERVICES LLC",
    "DUBAI – UNITED ARAB EMIRATES",
  ];
  const footerW = u(700);
  const footerX = (PAGE_W - footerW) / 2;
  const vmlParts: string[] = [
    vmlRect(0, 0, PAGE_W, PAGE_H, "#FFFFFF"),
    vmlRect(0, 0, u(21), PAGE_H, BLUE),
    vmlRoundRect(u(18), u(343), u(728), u(87), BLUE, u(16)),
    vmlRect(u(755), 0, PAGE_W - u(755), PAGE_H, GOLD),
  ];
  contacts.forEach((line, i) => {
    const size = fittedSize(meas, line, CONTACT, u(280), false);
    vmlParts.push(vmlText(u(58), u(24 + i * 23.5), u(280), size + 3, [line], size, INK, true));
  });
  for (const row of placed) {
    const y = row.y - shiftUp;
    const labelSize = fittedSize(meas, row.label, BODY, valueX - labelX - u(6), true);
    vmlParts.push(vmlText(labelX, y, valueX - labelX - u(6), BODY + 2, [row.label], labelSize, INK));
    row.lines.forEach((line, lineIndex) => {
      vmlParts.push(
        vmlText(valueX, y + lineIndex * row.lineGap, row.maxW, row.size + 2, [line], row.size, INK),
      );
    });
  }
  footerLines.forEach((line, i) => {
    const size = fittedSize(meas, line, FOOTER, footerW, true);
    useFace(meas, true);
    meas.fontSize(size);
    vmlParts.push(
      vmlText(footerX, u(i === 0 ? 360 : 396), footerW, size + 3, [line], size, "#FFFFFF", true, "center"),
    );
  });
  meas.end();
  return packDocx(PAGE_W, PAGE_H, pictures.join(""), vmlParts.join(""), media);
}

export async function buildIdCardDocx(
  job: TrainingJob,
  certificate: TrainingCertificate,
  verifyUrl: string | undefined,
  kind: IdCardDocxKind,
  fit: IdCardDocxFit = "same",
): Promise<Buffer> {
  if (kind === "new") return buildNewCardDocx(job, certificate, verifyUrl, fit);
  return buildOldCardDocx(job, certificate, verifyUrl, fit, kind === "previous");
}

export async function sendIdCardDocx(
  res: ServerResponse,
  job: TrainingJob,
  certificate: TrainingCertificate,
  verifyUrl: string | undefined,
  kind: IdCardDocxKind,
  fit: IdCardDocxFit = "same",
): Promise<void> {
  const buffer = await buildIdCardDocx(job, certificate, verifyUrl, kind, fit);
  const no = (certificate.certificateNo || "card").replace(/[^a-zA-Z0-9_-]/g, "_");
  const tag = [
    kind === "new" ? "card" : kind === "previous" ? "previous-id-card" : "old-card",
    fit === "shrink" ? "shrink" : "",
  ]
    .filter(Boolean)
    .join("-");
  res.writeHead(200, {
    "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "Cache-Control": "no-store",
    "Content-Disposition": `attachment; filename="${no}-${tag}.docx"`,
  });
  res.end(buffer);
}
