import { useEffect, useState } from "react";
import { api } from "../api";
import { useApp, usePageData } from "../app-context";
import { IssueModal } from "../components/IssueModal";
import { PageLoading } from "../components/PageLoading";
import { Paged } from "../components/Pagination";
import { certDate, jobSearchText, matchesSearch, newestFirst } from "../lib/jobs";
import type { Job } from "../types";
import { CertJobView, type CertKind, type InnerTab } from "./certificates/CertJobView";

export interface RenewalDashboardRow {
  jobId: string;
  jobOrderNo: string;
  trainingDate: string;
  jobStatus: string;
  name: string;
  company: string;
  course: string;
  idOrVisaNo: string;
  certificateId: string;
  attendeeId: string;
  previousCertificateNo: string;
  previousJobNo: string;
  previousExpiresOn: string;
  renewalStatus: "expired" | "expiring" | "valid";
}

const RENEWAL_FILTERS = [
  { id: "all", label: "All" },
  { id: "expired", label: "Expired" },
  { id: "expiring", label: "Expiring (90 days)" },
  { id: "valid", label: "Still valid" },
] as const;

function renewalRowSearchText(r: RenewalDashboardRow): string {
  return [r.jobOrderNo, r.name, r.company, r.course, r.previousCertificateNo, r.previousJobNo, r.idOrVisaNo].join(" ");
}

export function Certificates() {
  const { nav, go, perms } = useApp();
  const { data, reload } = usePageData(() => api<Job[]>("GET", "/api/training").catch(() => [] as Job[]));
  const { data: renewalRows, reload: reloadRenewals } = usePageData(
    () => api<RenewalDashboardRow[]>("GET", "/api/training/renewals").catch(() => [] as RenewalDashboardRow[]),
    [],
  );
  const [openId, setOpenId] = useState(nav.jobId || "");
  useEffect(() => {
    if (nav.jobId) setOpenId(nav.jobId);
  }, [nav.jobId]);
  const { loading: opening, data: openFull, reload: reloadOpen } = usePageData(
    () => (openId ? api<Job>("GET", `/api/training/${openId}`) : Promise.resolve(null)),
    [openId],
  );
  const [inner, setInner] = useState<InnerTab>("docs");
  const [search, setSearch] = useState("");
  const [renewalFilter, setRenewalFilter] = useState<(typeof RENEWAL_FILTERS)[number]["id"]>("all");
  const [issuing, setIssuing] = useState<Job | null>(null);
  const canIssue = perms.canIssueCerts();
  const canView = perms.canViewCerts();
  const tab = !canIssue
    ? nav.certTab === "renewals"
      ? "renewals"
      : "issued"
    : nav.certTab === "requests"
      ? "pending"
      : nav.certTab;

  if (!data) return <PageLoading label="Loading certificates…" />;

  const jobs = newestFirst(data);
  const switchTab = (t: string) => {
    setOpenId("");
    setSearch("");
    go("approvals", { certTab: t });
  };
  const openJob = (t: string, id: string) => {
    setOpenId(id);
    setInner("certs");
    if (t !== tab) go("approvals", { certTab: t });
  };
  const openFromRenewals = (id: string) => {
    setOpenId(id);
    setInner("certs");
    if (tab !== "renewals") go("approvals", { certTab: "renewals" });
  };

  const pending = jobs.filter((j) => j.status === "Submitted");
  const issued = jobs.filter((j) => (j.certificates || []).length);
  const issuedCount = issued.reduce((n, j) => n + (j.certificates || []).length, 0);
  const renewals = renewalRows ?? [];
  const filteredRenewals = renewals.filter((r) => {
    if (renewalFilter !== "all" && r.renewalStatus !== renewalFilter) return false;
    return matchesSearch(renewalRowSearchText(r), search);
  });
  const open = openFull && openFull.id === openId ? openFull : undefined;

  const tabButton = (t: string, label: string, count: number) => (
    <button className={tab === t ? "on" : ""} onClick={() => switchTab(t)}>
      {label} ({count})
    </button>
  );
  const searchBox = (placeholder: string) => (
    <input value={search} placeholder={placeholder} onChange={(e) => setSearch(e.target.value)} style={{ maxWidth: 420, marginBottom: 14 }} />
  );

  function jobTable(list: Job[], kind: CertKind) {
    if (!list.length)
      return (
        <div className="card">
          <p className="muted">Nothing here yet.</p>
        </div>
      );
    return (
      <div className="card">
        {searchBox("Search job no, company, trainee, course")}
        <p className="hint">Large lists stay in this table. Open one job at a time.</p>
        <Paged items={list.filter((j) => matchesSearch(jobSearchText(j), search))} resetKey={kind + "|" + search}>
          {(rows) => (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Job</th>
                    <th>Customer</th>
                    <th>Course</th>
                    <th>Date</th>
                    <th>People</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((j) => (
                    <tr key={j.id}>
                      <td>
                        <b>{j.jobNo}</b>
                      </td>
                      <td>{j.customerName || ""}</td>
                      <td>{j.course || "-"}</td>
                      <td>{j.trainingDate || "-"}</td>
                      <td>
                        {(j.attendees || []).length}
                        {(j.certificates || []).length ? ` / ${(j.certificates || []).length} certs` : ""}
                      </td>
                      <td>
                        <button className="btn sm" onClick={() => openJob(kind, j.id)}>
                          Open
                        </button>{" "}
                        {kind === "pending" && canIssue && (
                          <button className="btn ok sm" onClick={() => setIssuing(j)}>
                            Issue
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Paged>
      </div>
    );
  }

  function renewalTable() {
    if (!renewals.length)
      return (
        <div className="card">
          <p className="muted">No renewal matches yet. They appear when the same ID, company and course already has a certificate.</p>
        </div>
      );
    return (
      <div className="card">
        <div className="stat-filters" style={{ marginBottom: 12 }}>
          {RENEWAL_FILTERS.map((f) => (
            <button key={f.id} className={renewalFilter === f.id ? "on" : ""} type="button" onClick={() => setRenewalFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        {searchBox("Search job, trainee, company, course, previous cert")}
        <Paged items={filteredRenewals} resetKey={renewalFilter + "|" + search}>
          {(rows) => (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Job</th>
                    <th>Date</th>
                    <th>Trainee</th>
                    <th>Company</th>
                    <th>Course</th>
                    <th>Previous cert</th>
                    <th>Expires</th>
                    <th>Status</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.jobId}-${r.attendeeId}-${r.certificateId}-${r.previousCertificateNo}`}>
                      <td>
                        <b>{r.jobOrderNo}</b>
                      </td>
                      <td>{r.trainingDate || "-"}</td>
                      <td>{r.name}</td>
                      <td>{r.company}</td>
                      <td>{r.course}</td>
                      <td>
                        {r.previousCertificateNo} ({r.previousJobNo})
                      </td>
                      <td>{certDate(r.previousExpiresOn)}</td>
                      <td>
                        <span className={"chip " + (r.renewalStatus === "expired" ? "e" : r.renewalStatus === "expiring" ? "b" : "c")}>{r.renewalStatus}</span>
                      </td>
                      <td>
                        <button className="btn sm" type="button" onClick={() => openFromRenewals(r.jobId)}>
                          Open job
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Paged>
      </div>
    );
  }

  let body;
  if (openId && !open) {
    body = opening ? (
      <PageLoading />
    ) : (
      <div className="card">
        <p className="muted">Could not open that job.</p>
        <button className="btn ghost sm" onClick={() => setOpenId("")}>
          Back to list
        </button>
      </div>
    );
  } else if (tab === "renewals") {
    body =
      open && renewals.some((r) => r.jobId === open.id) ? (
        <CertJobView
          job={open}
          kind="issued"
          inner={inner}
          setInner={setInner}
          onBack={() => setOpenId("")}
          onIssue={() => setIssuing(open)}
          onChanged={() => {
            reload();
            reloadOpen();
            reloadRenewals();
          }}
        />
      ) : (
        <>
          <h3>Renewals</h3>
          <p className="hint">Same Emirates ID or passport, company and course as an earlier certificate.</p>
          {renewalTable()}
        </>
      );
  } else if (tab === "pending") {
    body =
      open && pending.some((j) => j.id === open.id) ? (
        <CertJobView
          job={open}
          kind="pending"
          inner={inner}
          setInner={setInner}
          onBack={() => setOpenId("")}
          onIssue={() => setIssuing(open)}
          onChanged={() => {
            reload();
            reloadOpen();
            reloadRenewals();
          }}
        />
      ) : (
        <>
          <h3>Pending</h3>
          <p className="hint">Search, then open one job. Do not load every form at once.</p>
          {jobTable(pending, "pending")}
        </>
      );
  } else {
    body =
      open && issued.some((j) => j.id === open.id) ? (
        <CertJobView
          job={open}
          kind="issued"
          inner={inner}
          setInner={setInner}
          onBack={() => setOpenId("")}
          onIssue={() => setIssuing(open)}
          onChanged={() => {
            reload();
            reloadOpen();
            reloadRenewals();
          }}
        />
      ) : (
        <>
          <h3>Issued</h3>
          <p className="hint">When many certificates arrive, stay on this list. Search, then open one job.</p>
          {jobTable(issued, "issued")}
        </>
      );
  }

  return (
    <>
      {canView ? (
        <div className="subtabs">
          {canIssue && tabButton("pending", "Pending", pending.length)}
          {tabButton("issued", "Issued", issuedCount)}
          {tabButton("renewals", "Renewals", renewals.length)}
        </div>
      ) : (
        <p className="hint">Certificates appear here after the Certificate Coordinator issues them.</p>
      )}
      {body}
      {issuing && (
        <IssueModal
          job={issuing}
          onClose={() => setIssuing(null)}
          onIssued={() => {
            setIssuing(null);
            setOpenId("");
            go("approvals", { certTab: "issued" });
            reload();
            reloadRenewals();
          }}
          onRejected={() => {
            setIssuing(null);
            reload();
          }}
        />
      )}
    </>
  );
}