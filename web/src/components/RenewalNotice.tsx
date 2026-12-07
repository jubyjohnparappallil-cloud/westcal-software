import { useState } from "react";
import { api } from "../api";
import { usePageData } from "../app-context";
import { certDate } from "../lib/jobs";

export interface CertificateRenewal {
  certificateId: string;
  attendeeId: string;
  name: string;
  company: string;
  course: string;
  previous: {
    jobNo: string;
    certificateNo: string;
    expiresOn: string;
    status: "expired" | "expiring" | "valid";
  };
}

function renewalText(item: CertificateRenewal): string {
  const when = certDate(item.previous.expiresOn);
  const previous = `${item.previous.certificateNo} on ${item.previous.jobNo}`;
  if (item.previous.status === "expired") {
    return `Renewed — ${item.name} already has ${item.course} for ${item.company}. Previous certificate ${previous} expired on ${when}.`;
  }
  if (item.previous.status === "expiring") {
    return `Renewed — ${item.name} already has ${item.course} for ${item.company}. Previous certificate ${previous} expires on ${when}.`;
  }
  return `Renewed — same ID, company and course. Previous certificate ${previous} is valid until ${when}.`;
}

/** Shows when this ID number already has the same company and course. */
export function RenewalNotice({
  jobId,
  onEdit,
  onRenewed,
}: {
  jobId: string;
  onEdit?: (certificateId: string) => void;
  onRenewed?: () => void;
}) {
  const { data, reload } = usePageData(
    () => api<CertificateRenewal[]>("GET", `/api/training/${jobId}/renewals`).catch(() => [] as CertificateRenewal[]),
    [jobId],
  );
  const [busy, setBusy] = useState("");
  if (!data?.length) return null;

  async function renew(item: CertificateRenewal) {
    if (!item.certificateId) return;
    const ok = confirm(
      `Create a new 1-year certificate for ${item.name}? The previous certificate stays on file. Expiry is one year from the training date.`,
    );
    if (!ok) return;
    setBusy(item.certificateId);
    try {
      const created = await api<{ certificateNo: string; expiresOn: string }>(
        "POST",
        `/api/training/${jobId}/certificates/${item.certificateId}/renew`,
        {},
      );
      alert(`New certificate ${created.certificateNo} is valid until ${certDate(created.expiresOn)}. Download it again.`);
      reload();
      onRenewed?.();
    } catch (e) {
      alert((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <div className="renew-list">
      {data.map((item) => (
        <div className="renew-note" key={`${item.attendeeId}-${item.certificateId}-${item.previous.certificateNo}`}>
          <div>{renewalText(item)}</div>
          <div className="renew-actions">
            {item.certificateId && onEdit && (
              <button type="button" className="btn sm" onClick={() => onEdit(item.certificateId)}>
                Edit details
              </button>
            )}
            {item.certificateId && onRenewed && (
              <button type="button" className="btn ok sm" disabled={busy === item.certificateId} onClick={() => void renew(item)}>
                Regenerate 1 year
              </button>
            )}
            {!item.certificateId && <span className="muted">Issue the certificates to create the new 1-year certificate.</span>}
          </div>
        </div>
      ))}
    </div>
  );
}
