import { downloadFile } from "../api";

const certBase = (jobId: string, certId: string) => `/api/training/${jobId}/certificates/${certId}`;

export type FieldFit = "same" | "shrink";
export type FieldFits = { name: FieldFit; company: FieldFit; course: FieldFit };

export function fieldFitsQuery(fits: FieldFits, extra: Record<string, string> = {}): string {
  const q = new URLSearchParams(extra);
  if (fits.name === "shrink") q.set("nameFit", "shrink");
  if (fits.company === "shrink") q.set("companyFit", "shrink");
  if (fits.course === "shrink") q.set("courseFit", "shrink");
  const text = q.toString();
  return text ? `?${text}` : "";
}

export const downloads = {
  certificate: (jobId: string, certId: string, no: string, fits?: FieldFits) =>
    downloadFile(`${certBase(jobId, certId)}/pdf${fits ? fieldFitsQuery(fits) : ""}`, no + "-certificate.pdf"),
  certificateNoPhoto: (jobId: string, certId: string, no: string, fits?: FieldFits) =>
    downloadFile(`${certBase(jobId, certId)}/nophoto-pdf${fits ? fieldFitsQuery(fits) : ""}`, no + "-certificate-nophoto.pdf"),
  certificateLayout: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/layout-pdf`, no + "-layout.pdf"),
  certificateContent: (jobId: string, certId: string, no: string, fits: FieldFits) =>
    downloadFile(`${certBase(jobId, certId)}/content-pdf${fieldFitsQuery(fits)}`, no + "-data.pdf"),
  certificateContentNoPhoto: (jobId: string, certId: string, no: string, fits: FieldFits) =>
    downloadFile(`${certBase(jobId, certId)}/content-nophoto-pdf${fieldFitsQuery(fits)}`, no + "-data-nophoto.pdf", {
      failMessage: "Inside data without photo download failed",
    }),
  certificateOld: (jobId: string, certId: string, no: string, fits: FieldFits) =>
    downloadFile(`${certBase(jobId, certId)}/old-docx${fieldFitsQuery(fits)}`, no + "-old-design.docx", {
      failMessage: "Old design document download failed",
    }),
  certificateSpecial: (jobId: string, certId: string, no: string, fits: FieldFits) =>
    downloadFile(
      `${certBase(jobId, certId)}/special-docx${fieldFitsQuery(fits, {
        ...(fits.name === "shrink" ? { specialNameFit: "shrink" } : {}),
        ...(fits.company === "shrink" ? { specialCompanyFit: "shrink" } : {}),
        ...(fits.course === "shrink" ? { specialCourseFit: "shrink" } : {}),
      })}`,
      no + "-special.docx",
      { failMessage: "Special certificate download failed" },
    ),
  card: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/card-pdf`, no + "-card.pdf", { failMessage: "Card PDF download failed" }),
  cardShrink: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/card-pdf?fit=shrink`, no + "-card-shrink.pdf", {
      failMessage: "Card PDF download failed",
    }),
  cardClassic: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/classic-card-pdf`, no + "-classic-card.pdf", {
      failMessage: "Old ID card download failed",
    }),
  cardClassicPrevious: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/classic-card-pdf?layout=previous`, no + "-previous-id-card.pdf", {
      failMessage: "Previous ID card download failed",
    }),
  cardClassicShrink: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/classic-card-pdf?fit=shrink`, no + "-old-card-shrink.pdf", {
      failMessage: "Old ID card download failed",
    }),
  cardClassicPreviousShrink: (jobId: string, certId: string, no: string) =>
    downloadFile(
      `${certBase(jobId, certId)}/classic-card-pdf?layout=previous&fit=shrink`,
      no + "-previous-id-card-shrink.pdf",
      { failMessage: "Previous ID card download failed" },
    ),
  cardDocx: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/card-docx`, no + "-card.docx", {
      failMessage: "ID card Word download failed",
    }),
  cardDocxShrink: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/card-docx?fit=shrink`, no + "-card-shrink.docx", {
      failMessage: "ID card Word download failed",
    }),
  cardClassicDocx: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/classic-card-docx`, no + "-old-card.docx", {
      failMessage: "Old ID card Word download failed",
    }),
  cardClassicDocxShrink: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/classic-card-docx?fit=shrink`, no + "-old-card-shrink.docx", {
      failMessage: "Old ID card Word download failed",
    }),
  cardClassicPreviousDocx: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/classic-card-docx?layout=previous`, no + "-previous-id-card.docx", {
      failMessage: "Previous ID card Word download failed",
    }),
  cardClassicPreviousDocxShrink: (jobId: string, certId: string, no: string) =>
    downloadFile(
      `${certBase(jobId, certId)}/classic-card-docx?layout=previous&fit=shrink`,
      no + "-previous-id-card-shrink.docx",
      { failMessage: "Previous ID card Word download failed" },
    ),
  cardLayout: (jobId: string, certId: string, no: string) =>
    downloadFile(`${certBase(jobId, certId)}/card-layout-pdf`, no + "-card-design.pdf", {
      failMessage: "Card design download failed",
    }),
  jobData: (jobId: string, jobNo: string) =>
    downloadFile(`/api/training/${jobId}/data-pdf`, jobNo + "-submitted-data.pdf", { failMessage: "Data PDF download failed" }),
  attendance: (jobId: string, jobNo: string) =>
    downloadFile(`/api/training/${jobId}/attendance-pdf`, "WESTCAL-" + jobNo + "-attendance.pdf", {
      failMessage: "Attendance PDF download failed",
    }),
  jobSheet: (jobId: string, jobNo: string) =>
    downloadFile(
      `/api/training/${jobId}/job-sheet-pdf`,
      "WESTCAL-" + String(jobNo || "job").replace(/^WC-/i, "").replace(/[^a-zA-Z0-9_-]/g, "_") + "-training-contract-review-form.pdf",
    ),
  workPermit: (jobId: string, jobNo: string) =>
    downloadFile(`/api/training/${jobId}/work-permit-pdf`, "WESTCAL-" + jobNo + "-work-permit.pdf"),
  review: (jobId: string, jobNo: string) =>
    downloadFile(
      `/api/training/${jobId}/review-pdf`,
      "WESTCAL-" + String(jobNo || "job").replace(/^WC-/i, "").replace(/[^a-zA-Z0-9_-]/g, "_") + "-training-contract-review-form.pdf",
    ),
  mappingProtocol: (jobId: string) =>
    downloadFile(`/api/training/${jobId}/protocol`, "mapping-protocol.docx", {
      failMessage: "Protocol download failed",
      useServerName: true,
    }),
};

export async function copyText(text: string, okMessage: string, promptLabel: string, promptValue = text) {
  try {
    await navigator.clipboard.writeText(text);
    alert(okMessage);
  } catch {
    prompt(promptLabel, promptValue);
  }
}

export function copyPublicLink(jobId: string) {
  const url = location.origin + "/public/training/" + jobId;
  const text =
    "Westcal training attendance — open this link, upload your Emirates ID, check your details, sign and send:\n" + url;
  return copyText(text, "Customer attendance link copied.", "Copy this customer link", url);
}

export function copyTraineeJoin(token: string, editToken?: string) {
  const url = location.origin + "/join/" + token + (editToken ? "/" + editToken : "");
  const text =
    "Westcal training — open this link, check your details, upload your Emirates ID, sign and send:\n" + url;
  return copyText(text, "Trainee link copied. Send it to that person:\n" + url, "Copy this trainee link", url);
}
