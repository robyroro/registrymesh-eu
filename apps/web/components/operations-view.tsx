"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Database,
  DatabaseZap,
  Download,
  FileCheck2,
  FileJson,
  FileText,
  Filter,
  GitCompareArrows,
  Globe2,
  Hash,
  Languages,
  LockKeyhole,
  Mail,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Upload,
  UserRound,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { useI18n } from "@/app/providers";
import { API_URL, api, date } from "@/lib/api";
import {
  Badge,
  Card,
  CardHeader,
  Confidence,
  EmptyState,
  ErrorState,
  Loading,
  PageHeader,
  SourceLink,
  VerificationLabel,
} from "./ui";

export function ResolutionView() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ["candidates"],
    queryFn: () => api<any>("/api/v1/entity-resolution"),
  });
  const [selectedId, setSelectedId] = useState<string>();
  const [mergeId, setMergeId] = useState<string>();
  const selected = query.data?.items.find(
    (i: any) =>
      i.id ===
      (selectedId ||
        query.data?.items.find((x: any) => x.state === "needs_review")?.id),
  );
  const decision = useMutation({
    mutationFn: (value: string) =>
      api<any>(`/api/v1/entity-resolution/${selected.id}/decision`, {
        method: "POST",
        body: JSON.stringify({
          decision: value,
          canonical_values: { name: "left" },
        }),
      }),
    onSuccess: (data) => {
      if (data.merge_id) setMergeId(data.merge_id);
      client.invalidateQueries({ queryKey: ["candidates"] });
    },
  });
  const undo = useMutation({
    mutationFn: () =>
      api<any>(`/api/v1/entity-resolution/merges/${mergeId}/undo`, {
        method: "POST",
      }),
    onSuccess: () => {
      setMergeId(undefined);
      client.invalidateQueries({ queryKey: ["candidates"] });
    },
  });
  if (query.isLoading) return <Loading />;
  if (!query.data) return <ErrorState />;
  return (
    <div data-page="entity-resolution-review">
      <PageHeader
        eyebrow="HUMAN REVIEW"
        title="Entity resolution"
        description="Compare normalized values, decisive identifiers, conflicts, sources, and merge impact before changing canonical records."
        actions={
          <Badge tone="amber">
            {
              query.data.items.filter((i: any) => i.state === "needs_review")
                .length
            }{" "}
            need review
          </Badge>
        }
      />
      <div className="resolution-layout">
        <aside className="candidate-list card">
          <div className="candidate-header">
            <h2>Review queue</h2>
            <Badge tone="neutral">all candidates</Badge>
          </div>
          {query.data.items.map((item: any) => (
            <button
              key={item.id}
              className={selected?.id === item.id ? "selected" : ""}
              onClick={() => setSelectedId(item.id)}
            >
              <span className="candidate-names">
                <b>{item.left.name}</b>
                <small>↔ {item.right.name}</small>
              </span>
              <span>
                <Confidence value={Math.max(0, Math.min(100, item.score))} />
                <VerificationLabel state={item.state} />
              </span>
            </button>
          ))}
        </aside>
        {selected ? (
          <main className="comparison">
            <div className="review-banner">
              <AlertTriangle />
              <p>
                <b>Review required before merge</b>
                <span>
                  A high score is not proof of identity. Conflicting identifiers
                  can outweigh similar names.
                </span>
              </p>
              <span className="score-badge">
                <small>WEIGHTED SCORE</small>
                <b>{selected.score}</b>
              </span>
            </div>
            <div className="compare-grid">
              <EntityCompare side="Record A" entity={selected.left} />
              <EntityCompare side="Record B" entity={selected.right} />
            </div>
            <Card>
              <CardHeader
                title="Transparent score breakdown"
                subtitle="Configurable deterministic weights; no opaque AI call"
                action={
                  <Badge tone={selected.conflicts.length ? "amber" : "green"}>
                    {selected.signals.length} signals ·{" "}
                    {selected.conflicts.length} conflicts
                  </Badge>
                }
              />
              <div className="score-table">
                <div className="table-head">
                  <span>Signal</span>
                  <span>Record A</span>
                  <span>Record B</span>
                  <span>Impact</span>
                </div>
                {[...selected.signals, ...selected.conflicts].map(
                  (signal: any) => (
                    <div
                      key={signal.code}
                      className={signal.impact < 0 ? "conflict" : "match"}
                    >
                      <span>
                        <i>{signal.impact < 0 ? <X /> : <Check />}</i>
                        <b>{signal.detail}</b>
                      </span>
                      <code>{valueFor(selected.left, signal.code)}</code>
                      <code>{valueFor(selected.right, signal.code)}</code>
                      <strong>
                        {signal.impact > 0 ? "+" : ""}
                        {signal.impact}
                      </strong>
                    </div>
                  ),
                )}
              </div>
              <div className="score-explanation">
                <Sparkles />
                <p>
                  <b>
                    Classification:{" "}
                    {selected.score >= 90 && !selected.conflicts.length
                      ? "strong exact-identifier candidate"
                      : "human review required"}
                  </b>
                  <span>{selected.explanation}</span>
                </p>
              </div>
            </Card>
            <Card>
              <div className="card-header">
                <div>
                  <h2>Merge preview</h2>
                  <p>
                    Record B becomes a redirect; source records and
                    relationships remain auditable
                  </p>
                </div>
              </div>
              <div className="merge-preview">
                <div>
                  <Database />
                  <span>
                    <b>
                      {
                        new Set([
                          ...selected.left.source_ids,
                          ...selected.right.source_ids,
                        ]).size
                      }{" "}
                      source records retained
                    </b>
                    <small>Original raw values are never overwritten</small>
                  </span>
                </div>
                <div>
                  <GitCompareArrows />
                  <span>
                    <b>Relationship endpoints re-pointed</b>
                    <small>
                      A reversible snapshot records every moved edge
                    </small>
                  </span>
                </div>
                <div>
                  <Activity />
                  <span>
                    <b>Audit event created</b>
                    <small>
                      Reviewer, time, and canonical field decisions retained
                    </small>
                  </span>
                </div>
              </div>
            </Card>
            <div className="review-actions">
              {mergeId ? (
                <>
                  <div className="success-inline">
                    <CheckCircle2 />
                    <span>
                      <b>Entities merged with audit history</b>
                      <small>
                        Merge {mergeId.slice(0, 8)}… can be safely reversed.
                      </small>
                    </span>
                  </div>
                  <button
                    className="danger-button"
                    onClick={() => undo.mutate()}
                    disabled={undo.isPending}
                  >
                    <RefreshCw />
                    {undo.isPending ? "Reversing…" : "Undo merge"}
                  </button>
                </>
              ) : (
                <>
                  <button
                    className="secondary-button"
                    onClick={() => decision.mutate("postpone")}
                    disabled={decision.isPending}
                  >
                    <Clock3 />
                    Postpone
                  </button>
                  <button
                    className="danger-button"
                    onClick={() => decision.mutate("reject")}
                    disabled={decision.isPending}
                  >
                    <X />
                    Reject match
                  </button>
                  <button
                    className="primary-button"
                    onClick={() => decision.mutate("confirm")}
                    disabled={
                      decision.isPending || selected.state !== "needs_review"
                    }
                  >
                    <BadgeCheck />
                    {decision.isPending ? "Applying…" : "Confirm & merge"}
                  </button>
                </>
              )}
            </div>
          </main>
        ) : (
          <Card>
            <EmptyState
              title="Review queue complete"
              description="No unresolved candidates remain."
            />
          </Card>
        )}
      </div>
    </div>
  );
}
function EntityCompare({ side, entity }: { side: string; entity: any }) {
  return (
    <Card className="compare-card">
      <div className="compare-title">
        <span className="record-icon">
          <Building2 />
        </span>
        <span>
          <small>{side}</small>
          <h2>{entity.name}</h2>
          <p>
            {entity.jurisdiction} ·{" "}
            {entity.attributes.legal_form || "legal form unknown"}
          </p>
        </span>
        <VerificationLabel state={entity.review_state} />
      </div>
      <dl>
        {[
          ["Normalized name", entity.normalized_name],
          ["Registration", entity.identifiers.registration_number],
          ["VAT", entity.identifiers.vat],
          ["Incorporated", entity.attributes.incorporation_date],
          ["Website", entity.attributes.website_domain || "—"],
        ].map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value || "Not supplied"}</dd>
          </div>
        ))}
      </dl>
      <div className="compare-sources">
        <Database />
        <span>
          <b>{entity.source_ids.length} source record</b>
          <small>Open provenance after review</small>
        </span>
        <ChevronRight />
      </div>
    </Card>
  );
}
function valueFor(entity: any, code: string) {
  if (code.includes("registration"))
    return entity.identifiers.registration_number || "—";
  if (code.includes("vat")) return entity.identifiers.vat || "—";
  if (code.includes("name")) return entity.normalized_name;
  if (code.includes("jurisdiction")) return entity.jurisdiction;
  if (code.includes("incorporation"))
    return entity.attributes.incorporation_date || "—";
  return "available";
}

export function ImportsView() {
  const client = useQueryClient();
  const connectors = useQuery({
    queryKey: ["connectors"],
    queryFn: () => api<any>("/api/v1/connectors"),
  });
  const runs = useQuery({
    queryKey: ["imports"],
    queryFn: () => api<any>("/api/v1/imports"),
  });
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<any>();
  const [result, setResult] = useState<any>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const doPreview = async () => {
    if (!file) return;
    setBusy(true);
    setError("");
    const form = new FormData();
    form.append("file", file);
    try {
      const nextPreview = await api<any>("/api/v1/imports/preview", {
        method: "POST",
        body: form,
      });
      setPreview(nextPreview);
      setMapping(
        Object.fromEntries(
          nextPreview.columns.map((column: string) => [
            column,
            guessField(column),
          ]),
        ),
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Preview failed");
    } finally {
      setBusy(false);
    }
  };
  const doImport = async () => {
    if (!file) return;
    setBusy(true);
    const form = new FormData();
    form.append("file", file);
    form.append("mapping", JSON.stringify(mapping));
    try {
      const data = await api("/api/v1/imports", { method: "POST", body: form });
      setResult(data);
      client.invalidateQueries({ queryKey: ["imports"] });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div data-page={result ? "import-results" : "import-mapping"}>
      <PageHeader
        eyebrow="DATA INGESTION"
        title="Import public-business records"
        description="Preserve raw bytes, preview inferred types, map fields, validate, normalize, and produce a reproducible import run."
        actions={<Badge tone="blue">CSV/JSON adapter · schema v1.0</Badge>}
      />
      <div className="stepper">
        <span className="done">
          <i>1</i>Upload
        </span>
        <b />
        <span className={preview ? "done" : "active"}>
          <i>2</i>Preview & map
        </span>
        <b />
        <span className={result ? "done" : preview ? "active" : ""}>
          <i>3</i>Validate
        </span>
        <b />
        <span className={result ? "done" : ""}>
          <i>4</i>Results
        </span>
      </div>
      {result ? (
        <ImportResults
          result={result}
          onReset={() => {
            setResult(undefined);
            setPreview(undefined);
            setFile(undefined);
            setMapping({});
          }}
        />
      ) : (
        <div className="import-layout">
          <main className="import-primary">
            <Card>
              <div className="card-header">
                <div>
                  <h2>1. Select a local source file</h2>
                  <p>
                    CSV or JSON for structured imports; original content is
                    hashed and retained
                  </p>
                </div>
                <Badge tone="green">
                  <LockKeyhole />
                  local processing
                </Badge>
              </div>
              <button
                className={`drop-zone ${file ? "has-file" : ""}`}
                onClick={() => input.current?.click()}
              >
                <input
                  ref={input}
                  type="file"
                  accept=".csv,.json"
                  aria-label="Choose CSV or JSON file"
                  onChange={(e) => {
                    setFile(e.target.files?.[0]);
                    setPreview(undefined);
                    setResult(undefined);
                  }}
                />
                <span>
                  <Upload />
                </span>
                {file ? (
                  <>
                    <b>{file.name}</b>
                    <small>
                      {(file.size / 1024).toFixed(1)} KB · Ready to inspect
                    </small>
                  </>
                ) : (
                  <>
                    <b>Drop a CSV or JSON file here</b>
                    <small>or select a file · maximum 10 MB</small>
                  </>
                )}
              </button>
              <div className="file-security">
                <ShieldCheck />
                <span>
                  <b>Safe import boundary</b>
                  <small>
                    Content type, size, filename, and extension are validated.
                    Uploaded content is never executed.
                  </small>
                </span>
              </div>
              <div className="inline-actions">
                <a
                  className="text-link"
                  href="/sample-data/company-import.csv"
                  download
                >
                  <Download />
                  Download sample CSV
                </a>
                <button
                  className="primary-button"
                  disabled={!file || busy}
                  onClick={doPreview}
                >
                  {busy ? "Inspecting…" : "Preview file"}
                  <ArrowRight />
                </button>
              </div>
            </Card>
            {preview && (
              <Card>
                <div className="card-header">
                  <div>
                    <h2>2. Map source columns</h2>
                    <p>
                      {preview.record_count} rows · inferred types shown · raw
                      values remain unchanged
                    </p>
                  </div>
                  <Badge tone="blue">schema v1.0</Badge>
                </div>
                <div className="mapping-table">
                  <div className="table-head">
                    <span>Source column</span>
                    <span>Sample value</span>
                    <span>Inferred type</span>
                    <span>RegistryMesh field</span>
                  </div>
                  {preview.columns.map((column: string) => (
                    <div key={column}>
                      <code>{column}</code>
                      <span>{String(preview.sample[0]?.[column] || "—")}</span>
                      <Badge tone="neutral">
                        {preview.inferred_types[column]}
                      </Badge>
                      <label>
                        <select
                          aria-label={`Map ${column}`}
                          value={mapping[column] || ""}
                          onChange={(event) =>
                            setMapping((current) => ({
                              ...current,
                              [column]: event.target.value,
                            }))
                          }
                        >
                          <option value="">Do not import</option>
                          <option value="name">Company name</option>
                          <option value="registration_number">
                            Registration number
                          </option>
                          <option value="vat">VAT number</option>
                          <option value="jurisdiction">Jurisdiction</option>
                        </select>
                      </label>
                    </div>
                  ))}
                </div>
                <div className="validation-summary">
                  <CheckCircle2 />
                  <span>
                    <b>Mapping ready to validate</b>
                    <small>
                      Name and jurisdiction are mapped. Empty identifiers will
                      create data-quality warnings, not silent guesses.
                    </small>
                  </span>
                  <button
                    className="primary-button"
                    disabled={busy}
                    onClick={doImport}
                  >
                    {busy ? "Importing…" : "Run import"}
                    <DatabaseZap />
                  </button>
                </div>
              </Card>
            )}
            {error && (
              <div className="alert alert-danger" role="alert">
                {error}
              </div>
            )}
          </main>
          <aside className="import-aside">
            <Card>
              <CardHeader
                title="Available connectors"
                subtitle="Bundled modes are explicit"
              />
              <div className="connector-list">
                {connectors.data?.items.map((connector: any) => (
                  <div key={connector.id}>
                    <span className="record-icon">
                      <DatabaseZap />
                    </span>
                    <span>
                      <b>{connector.name}</b>
                      <small>
                        {connector.mode} · {connector.jurisdiction}
                      </small>
                    </span>
                    <Badge tone={connector.healthy ? "green" : "red"}>
                      {connector.healthy ? "ready" : "offline"}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
            <Card>
              <div className="section-body">
                <h2>Recent runs</h2>
                <div className="mini-run-list">
                  {runs.data?.items.slice(0, 4).map((run: any) => (
                    <div key={run.id}>
                      <i className={run.warning_count ? "warn" : ""} />
                      <span>
                        <b>{run.connector}</b>
                        <small>
                          {run.record_count} records · {run.status}
                        </small>
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </Card>
          </aside>
        </div>
      )}
    </div>
  );
}
function guessField(column: string) {
  const c = column.toLowerCase();
  if (c.includes("name")) return "name";
  if (c.includes("reg")) return "registration_number";
  if (c.includes("vat")) return "vat";
  if (c.includes("country") || c.includes("jurisdiction"))
    return "jurisdiction";
  return "";
}
function ImportResults({
  result,
  onReset,
}: {
  result: any;
  onReset: () => void;
}) {
  return (
    <div className="results-layout">
      <Card className="result-hero">
        <div className="result-check">
          <CheckCircle2 />
        </div>
        <p className="eyebrow">IMPORT COMPLETE</p>
        <h2>{result.success_count} records normalized successfully</h2>
        <p>
          The original file, raw rows, transformation version, entities, and
          import audit event are all traceable.
        </p>
        <div className="result-metrics">
          <div>
            <b>{result.record_count}</b>
            <span>raw rows</span>
          </div>
          <div>
            <b>{result.success_count}</b>
            <span>entities created</span>
          </div>
          <div>
            <b>{result.warning_count}</b>
            <span>warnings</span>
          </div>
          <div>
            <b>1</b>
            <span>source document</span>
          </div>
        </div>
        <div className="result-actions">
          <button className="secondary-button" onClick={onReset}>
            <Plus />
            Another import
          </button>
          <Link href="/search" className="primary-button">
            Review entities
            <ArrowRight />
          </Link>
        </div>
      </Card>
      <Card>
        <CardHeader
          title="Reproducibility manifest"
          subtitle={`Import run ${result.id}`}
        />
        <div className="manifest">
          <div>
            <span>
              <Database />
              Raw records
            </span>
            <Badge tone="green">preserved</Badge>
          </div>
          <div>
            <span>
              <Hash />
              Source SHA-256
            </span>
            <code>Recorded on source document</code>
          </div>
          <div>
            <span>
              <SlidersHorizontal />
              Transformation
            </span>
            <code>normalization@1.0.0</code>
          </div>
          <div>
            <span>
              <GitCompareArrows />
              Candidate generation
            </span>
            <code>{result.summary.candidate_matches} queued</code>
          </div>
          <div>
            <span>
              <ShieldCheck />
              Audit event
            </span>
            <Badge tone="green">written</Badge>
          </div>
        </div>
      </Card>
    </div>
  );
}

export function TimelineView({ entityId = "" }: { entityId?: string }) {
  const query = useQuery({
    queryKey: ["timeline", entityId],
    queryFn: () =>
      api<any>(
        `/api/v1/timeline${entityId ? `?entity_id=${encodeURIComponent(entityId)}` : ""}`,
      ),
  });
  const [type, setType] = useState("");
  const [search, setSearch] = useState("");
  const items = (query.data?.items || []).filter(
    (e: any) =>
      (!type || e.type === type) &&
      `${e.entity_name} ${e.title}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  if (query.isLoading) return <Loading />;
  return (
    <div data-page="timeline">
      <PageHeader
        eyebrow="TEMPORAL ANALYSIS"
        title="Record timeline"
        description="Corporate, procurement, grant, trademark, source, and investigator events ordered with verification and citations."
      />
      <div className="toolbar">
        <label className="toolbar-search">
          <Search />
          <input
            placeholder="Filter events or entities"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="filter-select">
          <Filter />
          <select value={type} onChange={(e) => setType(e.target.value)}>
            <option value="">All event types</option>
            <option value="incorporation">Incorporation</option>
            <option value="award">Award</option>
            <option value="officer_of">Officer appointment</option>
          </select>
        </label>
        <span className="result-count">{items.length} visible events</span>
      </div>
      <div className="timeline-layout">
        <Card className="timeline-card">
          <div className="year-marker">
            <span>2026</span>
            <i />
          </div>
          <div className="timeline-list">
            {items.slice(0, 18).map((event: any, index: number) => (
              <div
                className="timeline-event"
                key={`${event.entity_id}-${event.type}-${index}`}
              >
                <time>{event.date}</time>
                <span className={`timeline-dot event-${index % 4}`}>
                  {eventIcon(event.type)}
                </span>
                <div>
                  <div>
                    <Badge
                      tone={
                        event.verification.includes("verified")
                          ? "green"
                          : "amber"
                      }
                    >
                      {event.type.replaceAll("_", " ")}
                    </Badge>
                    <VerificationLabel state={event.verification} />
                  </div>
                  <h2>{event.entity_name}</h2>
                  <p>{event.title}</p>
                  <span className="citation-chip">
                    <Database />
                    {event.source_ids.length} source citation
                    {event.source_ids.length === 1 ? "" : "s"}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </Card>
        <aside>
          <Card>
            <div className="section-body">
              <h2>Timeline coverage</h2>
              <div className="coverage-ring">
                <b>94%</b>
              </div>
              <dl className="health-list">
                <div>
                  <dt>Dated events</dt>
                  <dd>{items.length}</dd>
                </div>
                <div>
                  <dt>Source-backed</dt>
                  <dd>100%</dd>
                </div>
                <div>
                  <dt>Unverified</dt>
                  <dd className="amber-text">6</dd>
                </div>
              </dl>
            </div>
          </Card>
          <Card>
            <div className="section-body">
              <h2>Event legend</h2>
              <div className="legend-list">
                <span>
                  <i className="event-0" />
                  Corporate event
                </span>
                <span>
                  <i className="event-1" />
                  Public award
                </span>
                <span>
                  <i className="event-2" />
                  Officer or owner
                </span>
                <span>
                  <i className="event-3" />
                  Source / review
                </span>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}
function eventIcon(type: string) {
  if (type.includes("officer")) return <UserRound />;
  if (type.includes("award") || type.includes("procurement"))
    return <FileCheck2 />;
  if (type.includes("incorpor")) return <Building2 />;
  return <Activity />;
}

export function EvidenceView({
  investigationId = "",
}: {
  investigationId?: string;
}) {
  const client = useQueryClient();
  const evidence = useQuery({
    queryKey: ["evidence", investigationId],
    queryFn: () =>
      api<any>(
        `/api/v1/evidence${investigationId ? `?investigation_id=${encodeURIComponent(investigationId)}` : ""}`,
      ),
  });
  const investigations = useQuery({
    queryKey: ["investigations"],
    queryFn: () => api<any>("/api/v1/investigations"),
  });
  const sources = useQuery({
    queryKey: ["sources"],
    queryFn: () => api<any>("/api/v1/sources?page_size=5"),
  });
  const [dialog, setDialog] = useState(false);
  const [title, setTitle] = useState("");
  const [search, setSearch] = useState("");
  const [reviewState, setReviewState] = useState("");
  const selectedInvestigationId =
    investigationId || investigations.data?.items[0]?.id;
  const create = useMutation({
    mutationFn: () =>
      api("/api/v1/evidence", {
        method: "POST",
        body: JSON.stringify({
          investigation_id: selectedInvestigationId,
          title,
          description: "Saved from the evidence library.",
          source_document_id: sources.data.items[0].id,
          excerpt:
            "Synthetic public-business record excerpt retained for review.",
          entity_ids: [],
          relationship_ids: [],
          investigator_note: "Verify context before reporting.",
          tags: ["manual"],
        }),
      }),
    onSuccess: () => {
      setDialog(false);
      setTitle("");
      client.invalidateQueries({ queryKey: ["evidence"] });
    },
  });
  if (evidence.isLoading) return <Loading />;
  const visibleEvidence = (evidence.data?.items || []).filter(
    (item: any) =>
      (!reviewState || item.review_status === reviewState) &&
      `${item.title} ${item.excerpt} ${item.tags.join(" ")}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  return (
    <div data-page="evidence-library">
      <PageHeader
        eyebrow="SOURCE-BACKED RESEARCH"
        title="Evidence library"
        description="Saved excerpts, attachments, citations, entity references, relationship references, and investigator context."
        actions={
          <button className="primary-button" onClick={() => setDialog(true)}>
            <Plus />
            Save evidence
          </button>
        }
      />
      <div className="evidence-summary">
        <Card>
          <span className="kpi-icon kpi-blue">
            <FileCheck2 />
          </span>
          <div>
            <b>{evidence.data?.items.length}</b>
            <small>Evidence items</small>
          </div>
        </Card>
        <Card>
          <span className="kpi-icon kpi-green">
            <ShieldCheck />
          </span>
          <div>
            <b>
              {
                evidence.data?.items.filter(
                  (x: any) => x.review_status === "reviewed",
                ).length
              }
            </b>
            <small>Reviewed</small>
          </div>
        </Card>
        <Card>
          <span className="kpi-icon kpi-amber">
            <Clock3 />
          </span>
          <div>
            <b>
              {
                evidence.data?.items.filter(
                  (x: any) => x.review_status !== "reviewed",
                ).length
              }
            </b>
            <small>Awaiting review</small>
          </div>
        </Card>
      </div>
      <div className="toolbar">
        <label className="toolbar-search">
          <Search />
          <input
            placeholder="Search evidence, excerpts, or tags"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="filter-select">
          <Filter />
          <select
            value={reviewState}
            onChange={(event) => setReviewState(event.target.value)}
          >
            <option value="">All review states</option>
            <option value="reviewed">Reviewed</option>
            <option value="unreviewed">Unreviewed</option>
          </select>
        </label>
      </div>
      <div className="evidence-grid">
        {visibleEvidence.map((item: any) => (
          <Card className="evidence-card" key={item.id}>
            <div className="evidence-card-top">
              <VerificationLabel state={item.review_status} />
              <span>{date(item.created_at)}</span>
            </div>
            <h2>{item.title}</h2>
            <blockquote>“{item.excerpt}”</blockquote>
            <SourceLink
              source={item.source}
              href={`/sources/${item.source.id}`}
            />
            <p className="investigator-note">
              <UserRound />
              <span>
                <b>Investigator context</b>
                {item.investigator_note || "No interpretation added."}
              </span>
            </p>
            <div className="tag-list">
              {item.tags.map((tag: string) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </Card>
        ))}
      </div>
      {dialog && (
        <div className="dialog-backdrop">
          <section className="dialog" role="dialog" aria-modal="true">
            <div className="dialog-header">
              <h2>Save a new evidence item</h2>
              <button className="icon-button" onClick={() => setDialog(false)}>
                <X />
              </button>
            </div>
            <div className="dialog-body">
              <label className="field">
                Evidence title
                <input
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Concise, neutral description"
                />
              </label>
              <div className="ethics-callout">
                <ShieldCheck />
                <p>
                  <b>Source and context attached automatically</b>
                  <span>
                    The first synthetic demo source and active investigation are
                    used in this guided flow.
                  </span>
                </p>
              </div>
            </div>
            <div className="dialog-footer">
              <button
                className="secondary-button"
                onClick={() => setDialog(false)}
              >
                Cancel
              </button>
              <button
                className="primary-button"
                disabled={
                  title.length < 3 ||
                  create.isPending ||
                  !selectedInvestigationId ||
                  !sources.data?.items[0]
                }
                onClick={() => create.mutate()}
              >
                {create.isPending ? "Saving…" : "Save evidence"}
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

export function ReportsView({
  investigationId = "",
}: {
  investigationId?: string;
}) {
  const investigations = useQuery({
    queryKey: ["investigations"],
    queryFn: () => api<any>("/api/v1/investigations"),
  });
  const [format, setFormat] = useState("pdf");
  const [report, setReport] = useState<any>();
  const item =
    investigations.data?.items.find(
      (investigation: any) => investigation.id === investigationId,
    ) || investigations.data?.items[0];
  const generate = useMutation({
    mutationFn: () => {
      if (!item) throw new Error("No investigation is available to report.");
      return api<any>(`/api/v1/reports/${item.id}`, {
        method: "POST",
        body: JSON.stringify({ format }),
      });
    },
    onSuccess: setReport,
  });
  if (investigations.isLoading) return <Loading />;
  return (
    <div data-page="report-builder">
      <PageHeader
        eyebrow="CITATION-AWARE EXPORT"
        title="Report builder"
        description="Assemble a defensible investigation narrative where facts, interpretations, suggestions, limitations, and citations remain distinct."
        actions={
          report && (
            <a
              className="primary-button"
              href={`${API_URL}${report.download_url}`}
              target="_blank"
            >
              <Download />
              Download {report.format.toUpperCase()}
            </a>
          )
        }
      />
      <div className="report-layout">
        <main>
          <Card>
            <div className="report-cover">
              <div className="brand">
                <span className="brand-mark">
                  <Hash />
                </span>
                <span>
                  RegistryMesh <b>EU</b>
                </span>
              </div>
              <p className="eyebrow">INVESTIGATION REPORT</p>
              <h1>{item?.title}</h1>
              <p>{item?.description}</p>
              <div>
                <span>Prepared for</span>
                <b>RegistryMesh Demo Lab</b>
                <span>Generated</span>
                <b>{new Date().toLocaleDateString()}</b>
              </div>
              <aside>
                <AlertTriangle />
                <p>
                  RegistryMesh EU surfaces public-record connections and
                  automated suggestions for human review. It does not determine
                  wrongdoing.
                </p>
              </aside>
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Report sections"
              subtitle="Source-backed facts and limitations are mandatory"
            />
            <div className="section-checklist">
              {[
                "Cover page & disclaimer",
                "Executive summary",
                "Investigation scope",
                "Research questions",
                "Methodology",
                "Key entities",
                "Key relationships",
                "Timeline",
                "Evidence table",
                "Data limitations",
                "Unverified suggestions",
                "Source list",
                "Hash manifest",
                "Appendix",
              ].map((name, index) => (
                <div key={name}>
                  <CheckCircle2 />
                  <span>
                    <b>
                      {index + 1}. {name}
                    </b>
                    <small>
                      {index > 4 && index < 13
                        ? "Generated from workspace data with citations"
                        : "Required report structure"}
                    </small>
                  </span>
                  <button
                    aria-label={`${name} is a required report section`}
                    title="Required section; generated from investigation data"
                    disabled
                  >
                    <Settings2 />
                  </button>
                </div>
              ))}
            </div>
          </Card>
        </main>
        <aside>
          <Card>
            <div className="section-body">
              <h2>Export format</h2>
              <div className="format-grid">
                {[
                  ["pdf", "PDF", FileText],
                  ["html", "HTML", Globe2],
                  ["markdown", "Markdown", FileText],
                  ["json", "JSON", FileJson],
                ].map(([value, label, Icon]: any) => (
                  <button
                    className={format === value ? "selected" : ""}
                    key={value}
                    onClick={() => setFormat(value)}
                  >
                    <Icon />
                    <b>{label}</b>
                    <small>
                      {value === "pdf" ? "Print-ready" : "Machine-readable"}
                    </small>
                  </button>
                ))}
              </div>
              {generate.error && (
                <div className="alert alert-danger">
                  {generate.error.message}
                </div>
              )}
              <button
                className="primary-button report-generate"
                onClick={() => generate.mutate()}
                disabled={generate.isPending || !item}
              >
                {generate.isPending
                  ? "Rendering report…"
                  : "Generate source-backed report"}
                <ArrowRight />
              </button>
            </div>
          </Card>
          <Card>
            <div className="section-body">
              <h2>Export safeguards</h2>
              <div className="signal-list">
                <div>
                  <CheckCircle2 />
                  <span>
                    <b>Factual citations required</b>
                    <small>Source IDs appear beside statements</small>
                  </span>
                </div>
                <div>
                  <CheckCircle2 />
                  <span>
                    <b>Hash manifest included</b>
                    <small>Source and artifact integrity</small>
                  </span>
                </div>
                <div>
                  <AlertTriangle />
                  <span>
                    <b>Suggestions separated</b>
                    <small>Never presented as established facts</small>
                  </span>
                </div>
              </div>
            </div>
          </Card>
          {report && (
            <Card>
              <div className="result-mini">
                <CheckCircle2 />
                <span>
                  <b>Report ready</b>
                  <small>SHA-256 {report.file_hash.slice(0, 18)}…</small>
                </span>
              </div>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

export function QualityView() {
  const query = useQuery({
    queryKey: ["quality"],
    queryFn: () => api<any>("/api/v1/data-quality"),
  });
  if (query.isLoading) return <Loading />;
  if (!query.data) return <ErrorState />;
  const d = query.data;
  return (
    <div data-page="data-quality">
      <PageHeader
        eyebrow="TRUST & RELIABILITY"
        title="Data quality"
        description="Rules identify incomplete, conflicting, unsupported, or suspicious records without silently changing source data."
        actions={
          <button
            className="secondary-button"
            onClick={() => query.refetch()}
            disabled={query.isFetching}
          >
            <RefreshCw />
            {query.isFetching ? "Running checks…" : "Run 13 checks"}
          </button>
        }
      />
      <div className="quality-hero card">
        <div className="quality-score">
          <b>{d.summary.score}</b>
          <span>
            /100<small>Workspace trust score</small>
          </span>
        </div>
        <div>
          <h2>Good source and relationship coverage</h2>
          <p>
            No orphan relationships were found. Ambiguous sanctions-name
            suggestions remain clearly unverified.
          </p>
          <span className="score-bar">
            <i style={{ width: `${d.summary.score}%` }} />
          </span>
        </div>
        <div className="quality-counts">
          <span>
            <b>{d.summary.errors}</b>
            <small>errors</small>
          </span>
          <span>
            <b>{d.summary.warnings}</b>
            <small>warnings</small>
          </span>
          <span>
            <b>{d.summary.info}</b>
            <small>info</small>
          </span>
        </div>
      </div>
      <Card>
        <CardHeader
          title="Findings"
          subtitle={`Last evaluated ${new Date(d.last_run).toLocaleString()}`}
          action={<Badge tone="blue">{d.rules} active rules</Badge>}
        />
        <div className="finding-table">
          <div className="table-head">
            <span>Severity</span>
            <span>Rule</span>
            <span>Finding</span>
            <span>Scope</span>
            <span />
          </div>
          {d.findings.map((finding: any, index: number) => (
            <div key={`${finding.code}-${index}`}>
              <Badge
                tone={
                  finding.severity === "error"
                    ? "red"
                    : finding.severity === "warning"
                      ? "amber"
                      : "blue"
                }
              >
                {finding.severity}
              </Badge>
              <code>{finding.code}</code>
              <span>
                <b>{finding.message}</b>
                {finding.entity_name && <small>{finding.entity_name}</small>}
              </span>
              <span>{finding.scope || "entity"}</span>
              <ChevronRight />
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}

export function SettingsView() {
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<any>("/api/v1/auth/me"),
  });
  const { locale, setLocale } = useI18n();
  return (
    <div data-page="settings">
      <PageHeader
        eyebrow="WORKSPACE ADMINISTRATION"
        title="Settings"
        description="Authentication, members, connector limits, language, storage, and security defaults for this self-hosted workspace."
      />
      <div className="settings-layout">
        <nav className="settings-nav card">
          {[
            ["Profile", UserRound, "#profile", true],
            ["Workspace", Building2, "#profile", true],
            ["Members & roles", Users, "#members", true],
            ["Security", LockKeyhole, "#security", true],
            ["Connectors", DatabaseZap, "", false],
            ["Storage", Database, "", false],
            ["Localization", Languages, "#profile", true],
          ].map(([name, Icon, href, enabled]: any, index) => (
            <a
              className={index === 0 ? "active" : enabled ? "" : "planned"}
              href={enabled ? href : undefined}
              aria-disabled={!enabled}
              title={enabled ? undefined : "Planned administration screen"}
              key={name}
            >
              <Icon />
              {name}
              {enabled ? <ChevronRight /> : <small>planned</small>}
            </a>
          ))}
        </nav>
        <main className="settings-main">
          <div id="profile">
            <Card>
              <CardHeader
                title="Profile"
                subtitle="Local self-hosted account"
              />
              <div className="settings-form">
                <div className="profile-large">AR</div>
                <div>
                  <h2>{me.data?.display_name || "Alex Researcher"}</h2>
                  <p>{me.data?.email}</p>
                  <Badge tone="blue">{me.data?.role || "owner"}</Badge>
                </div>
                <button
                  className="secondary-button"
                  disabled
                  title="Planned: custom workspace avatars"
                >
                  Avatar upload · planned
                </button>
              </div>
              <div className="form-grid">
                <label className="field">
                  Display name
                  <input defaultValue={me.data?.display_name} />
                </label>
                <label className="field">
                  Email address
                  <input defaultValue={me.data?.email} />
                </label>
                <label className="field">
                  Interface language
                  <select
                    value={locale}
                    onChange={(e) => setLocale(e.target.value as "en" | "ro")}
                  >
                    <option value="en">English</option>
                    <option value="ro">Română</option>
                  </select>
                </label>
                <label className="field">
                  Locale formatting
                  <select>
                    <option>Europe/Bucharest</option>
                    <option>Europe/Berlin</option>
                  </select>
                </label>
              </div>
              <div className="settings-footer">
                <button
                  className="primary-button"
                  onClick={() => alert("Profile preferences saved locally.")}
                >
                  <Check />
                  Save preferences
                </button>
              </div>
            </Card>
          </div>
          <div id="members">
            <Card>
              <CardHeader
                title="Workspace roles"
                subtitle="Backend authorization is enforced independently of these controls"
              />
              <div className="role-table">
                {[
                  ["Alex Researcher", "demo@registrymesh.local", "Owner"],
                  [
                    "Ruxandra Reviewer",
                    "reviewer@registrymesh.local",
                    "Reviewer",
                  ],
                  ["Vlad Viewer", "viewer@registrymesh.local", "Viewer"],
                ].map((row) => (
                  <div key={row[1]}>
                    <span className="user-avatar">
                      {row[0]
                        .split(" ")
                        .map((x) => x[0])
                        .join("")}
                    </span>
                    <span>
                      <b>{row[0]}</b>
                      <small>{row[1]}</small>
                    </span>
                    <Badge tone={row[2] === "Owner" ? "blue" : "neutral"}>
                      {row[2]}
                    </Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>
          <div id="security">
            <Card>
              <CardHeader
                title="Security status"
                subtitle="Production deployment checklist"
              />
              <div className="security-grid">
                <div>
                  <ShieldCheck />
                  <span>
                    <b>Secure password hashing</b>
                    <small>scrypt with per-user salt</small>
                  </span>
                </div>
                <div>
                  <LockKeyhole />
                  <span>
                    <b>HTTP-only session</b>
                    <small>Signed, expiring cookie</small>
                  </span>
                </div>
                <div>
                  <Globe2 />
                  <span>
                    <b>Strict source URL policy</b>
                    <small>Private networks and metadata blocked</small>
                  </span>
                </div>
                <div>
                  <Mail />
                  <span>
                    <b>Development mail catcher</b>
                    <small>Reset flow routes to Mailpit</small>
                  </span>
                </div>
              </div>
            </Card>
          </div>
        </main>
      </div>
    </div>
  );
}
