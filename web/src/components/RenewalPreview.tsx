import { useEffect, useState } from "react";
import { api } from "../api";

type CallApi = <T>(method: string, path: string, body?: unknown) => Promise<T>;
import { certDate } from "../lib/jobs";
import type { CertificateRenewal } from "./RenewalNotice";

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

/** Live renewal warning while entering trainee ID, company and course (before Add). */
export function RenewalPreview({
  jobId,
  idOrVisaNo,
  company,
  course,
  name,
  callApi = api,
}: {
  jobId: string;
  idOrVisaNo: string;
  company: string;
  course: string;
  name?: string;
  callApi?: CallApi;
}) {
  const [hits, setHits] = useState<CertificateRenewal[]>([]);

  useEffect(() => {
    const id = idOrVisaNo.trim();
    const co = company.trim();
    const cr = course.trim();
    if (!id || !co || !cr) {
      setHits([]);
      return;
    }
    const timer = window.setTimeout(() => {
      callApi<CertificateRenewal[]>("POST", `/api/training/${jobId}/renewals/preview`, {
        idOrVisaNo: id,
        company: co,
        course: cr,
        name: name?.trim() || undefined,
      })
        .then(setHits)
        .catch(() => setHits([]));
    }, 350);
    return () => window.clearTimeout(timer);
  }, [jobId, idOrVisaNo, company, course, name, callApi]);

  if (!hits.length) return null;

  return (
    <div className="renew-list" style={{ marginTop: 10 }}>
      {hits.map((item) => (
        <div className="renew-note" key={item.previous.certificateNo}>
          <div>{renewalText(item)}</div>
          <p className="hint" style={{ margin: "6px 0 0" }}>
            You can still add this trainee. Issue or regenerate certificates from the job when ready.
          </p>
        </div>
      ))}
    </div>
  );
}