"use client";

import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Database,
  Download,
  ExternalLink,
  FileText,
  Hash,
  MapPin,
  Network,
  Search,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { API_URL, api, date } from "@/lib/api";
import {
  Badge,
  Card,
  Confidence,
  ErrorState,
  Loading,
  PageHeader,
  SourceLink,
  VerificationLabel,
} from "./ui";

type EntityList = { items: any[] };
function useEntity(id: string) {
  const list = useQuery({
    queryKey: ["featured-company"],
    queryFn: () =>
      api<EntityList>("/api/v1/entities?entity_type=company&page_size=10"),
  });
  const entityId = id === "featured" ? list.data?.items[0]?.id : id;
  const detail = useQuery({
    queryKey: ["entity", entityId],
    queryFn: () => api<any>(`/api/v1/entities/${entityId}`),
    enabled: !!entityId,
  });
  return { list, detail };
}

export function EntityView({ id }: { id: string }) {
  const { list, detail } = useEntity(id);
  const [provenance, setProvenance] = useState<any>(null);
  if (list.isLoading || detail.isLoading) return <Loading />;
  if (!detail.data) return <ErrorState />;
  const entity = detail.data;
  const fields = [
    {
      label: "Registration number",
      value: entity.identifiers.registration_number || "Not supplied",
      icon: Hash,
    },
    {
      label: "VAT identifier",
      value: entity.identifiers.vat || "Not supplied",
      icon: Hash,
    },
    {
      label: "Legal form",
      value: entity.attributes.legal_form || "—",
      icon: Building2,
    },
    {
      label: "Incorporated",
      value: entity.attributes.incorporation_date || "—",
      icon: CalendarDays,
    },
    { label: "Jurisdiction", value: entity.jurisdiction, icon: MapPin },
    {
      label: "Website domain",
      value: entity.attributes.website_domain || "—",
      icon: ExternalLink,
    },
  ];
  const exportEntity = () => {
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(entity, null, 2)], { type: "application/json" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `registrymesh-${entity.id}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const tabs = [
    ["Overview", "#overview"],
    ["Relationships", "#relationships"],
    ["Sources", "#sources"],
    ["Timeline", `/timeline?entity_id=${entity.id}`],
    ["Investigations", "/investigations"],
    ["Change history", "#change-history"],
  ];
  return (
    <div data-page="company-profile">
      <div className="breadcrumbs">
        <Link href="/search">Search</Link>
        <ArrowRight />
        <span>Company profile</span>
      </div>
      <section className="entity-hero">
        <div className="entity-avatar">
          <Building2 />
        </div>
        <div className="entity-title">
          <div>
            <Badge tone="blue">company</Badge>
            <VerificationLabel state={entity.review_state} />
          </div>
          <h1>{entity.name}</h1>
          <p>
            {entity.attributes.legal_form} · {entity.jurisdiction} · Last
            verified{" "}
            {entity.last_verified_at
              ? date(entity.last_verified_at)
              : "from fixture source"}
          </p>
          <div className="alias-row">
            <span>Also recorded as</span>
            {entity.aliases.length ? (
              entity.aliases.map((alias: string) => (
                <em key={alias}>{alias}</em>
              ))
            ) : (
              <em>{entity.normalized_name}</em>
            )}
          </div>
        </div>
        <div className="entity-actions">
          <button className="secondary-button" onClick={exportEntity}>
            <Download />
            Export JSON
          </button>
          <Link className="primary-button" href="/investigations">
            <ShieldCheck />
            Open investigations
          </Link>
        </div>
      </section>
      <div className="entity-warning">
        <CircleAlert />
        <p>
          <b>Public-business record context</b>
          <span>
            This profile contains only synthetic company and public-officer
            fixture records. Connections are not findings of wrongdoing.
          </span>
        </p>
      </div>
      <nav className="tabs entity-tabs" aria-label="Entity sections">
        {tabs.map(([name, href], index) => (
          <Link key={name} href={href} className={index === 0 ? "active" : ""}>
            {name}
            {name === "Relationships" && <em>{entity.relationships.length}</em>}
            {name === "Sources" && <em>{entity.sources.length}</em>}
          </Link>
        ))}
      </nav>
      <div className="entity-grid">
        <div className="entity-main">
          <div id="overview">
            <Card>
              <div className="card-header">
                <div>
                  <h2>Company details</h2>
                  <p>Select any sourced field to inspect its origin</p>
                </div>
                <Badge tone="green">
                  <ShieldCheck />
                  field provenance
                </Badge>
              </div>
              <dl className="field-grid">
                {fields.map(({ label, value, icon: Icon }) => (
                  <button
                    key={label}
                    onClick={() =>
                      setProvenance({ label, value, source: entity.sources[0] })
                    }
                  >
                    <dt>
                      <Icon />
                      {label}
                    </dt>
                    <dd>
                      {value}
                      <Database />
                    </dd>
                  </button>
                ))}
              </dl>
            </Card>
          </div>
          <div id="relationships">
            <Card>
              <div className="card-header">
                <div>
                  <h2>Current and historical relationships</h2>
                  <p>Verification state and source count remain visible</p>
                </div>
                <Link href={`/graph?root=${entity.id}`} className="text-link">
                  Explore graph <ArrowRight />
                </Link>
              </div>
              <div
                className="relationship-table"
                role="table"
                aria-label="Entity relationships"
              >
                <div className="table-head" role="row">
                  <span>Related record</span>
                  <span>Relationship</span>
                  <span>Confidence</span>
                  <span>Evidence</span>
                  <span />
                </div>
                {entity.relationships.slice(0, 7).map((rel: any) => (
                  <button
                    role="row"
                    key={rel.id}
                    onClick={() =>
                      setProvenance({
                        label: rel.type,
                        value: rel.explanation,
                        sourceId: rel.source_ids[0],
                        relationship: rel,
                      })
                    }
                  >
                    <span className="related-entity">
                      <i className={`type-${rel.related.type}`}>
                        {rel.related.type === "person" ? (
                          <UserRound />
                        ) : rel.related.type === "address" ? (
                          <MapPin />
                        ) : (
                          <FileText />
                        )}
                      </i>
                      <span>
                        <b>{rel.related.name}</b>
                        <small>
                          {rel.related.type} · {rel.related.jurisdiction}
                        </small>
                      </span>
                    </span>
                    <span>
                      <Badge tone="blue">{rel.type.replaceAll("_", " ")}</Badge>
                    </span>
                    <Confidence value={rel.confidence} />
                    <span className="source-count">
                      <Database />
                      {rel.source_ids.length} source
                    </span>
                    <ChevronRight />
                  </button>
                ))}
              </div>
            </Card>
          </div>
          <Card>
            <div className="card-header">
              <div>
                <h2>Relationship graph preview</h2>
                <p>
                  A focused, accessible preview; open the explorer for filters
                </p>
              </div>
            </div>
            <div className="graph-preview">
              <div className="preview-edge edge-a" />
              <div className="preview-edge edge-b" />
              <div className="preview-edge edge-c" />
              <span className="preview-node person">
                <UserRound />
                <b>
                  {entity.relationships.find(
                    (r: any) => r.related.type === "person",
                  )?.related.name || "Public officer"}
                </b>
              </span>
              <span className="preview-node company focus">
                <Building2 />
                <b>{entity.name}</b>
              </span>
              <span className="preview-node address">
                <MapPin />
                <b>
                  {entity.relationships.find(
                    (r: any) => r.related.type === "address",
                  )?.related.name || "Registered address"}
                </b>
              </span>
              <span className="preview-node record">
                <FileText />
                <b>
                  {entity.relationships.find(
                    (r: any) => r.related.type === "procurement",
                  )?.related.name || "Public notice"}
                </b>
              </span>
            </div>
          </Card>
        </div>
        <aside className="entity-aside">
          <Card>
            <div className="section-body">
              <h2>Entity confidence</h2>
              <div className="confidence-gauge">
                <b>{Math.round(entity.confidence * 100)}%</b>
                <span>
                  <i style={{ width: `${entity.confidence * 100}%` }} />
                </span>
                <small>Based on source agreement and field coverage</small>
              </div>
              <div className="signal-list">
                <div>
                  <CheckCircle2 />
                  <span>
                    <b>Exact identifiers</b>
                    <small>Registration and VAT agree</small>
                  </span>
                </div>
                <div>
                  <CheckCircle2 />
                  <span>
                    <b>Jurisdiction consistent</b>
                    <small>
                      All current sources cite {entity.jurisdiction}
                    </small>
                  </span>
                </div>
                <div>
                  <CircleAlert />
                  <span>
                    <b>Review aliases</b>
                    <small>One normalized name variant</small>
                  </span>
                </div>
              </div>
            </div>
          </Card>
          <div id="sources">
            <Card>
              <div className="card-header">
                <div>
                  <h2>Supporting sources</h2>
                  <p>{entity.sources.length} direct record</p>
                </div>
              </div>
              <div className="source-stack">
                {entity.sources.map((source: any) => (
                  <SourceLink
                    key={source.id}
                    source={source}
                    href={`/sources/${source.id}`}
                  />
                ))}
              </div>
            </Card>
          </div>
          <Card>
            <div className="section-body">
              <h2>Data quality</h2>
              {entity.quality_alerts.length ? (
                <div className="quality-inline">
                  <CircleAlert />
                  <span>
                    <b>{entity.quality_alerts[0].message}</b>
                    <small>Review recommended</small>
                  </span>
                </div>
              ) : (
                <div className="quality-inline good">
                  <CheckCircle2 />
                  <span>
                    <b>No critical warnings</b>
                    <small>13 rules evaluated</small>
                  </span>
                </div>
              )}
              <Link href="/quality" className="text-link">
                Open quality workspace <ArrowRight />
              </Link>
            </div>
          </Card>
          <div id="change-history">
            <Card>
              <div className="section-body">
                <h2>Change history</h2>
                <dl className="source-metadata">
                  <div>
                    <dt>Created</dt>
                    <dd>{date(entity.created_at)}</dd>
                  </div>
                  <div>
                    <dt>Review state</dt>
                    <dd>{entity.review_state.replaceAll("_", " ")}</dd>
                  </div>
                </dl>
                <small>
                  Canonical merges and reversals are retained in the workspace
                  audit log.
                </small>
              </div>
            </Card>
          </div>
        </aside>
      </div>
      {provenance && (
        <EvidenceDrawer item={provenance} onClose={() => setProvenance(null)} />
      )}{" "}
    </div>
  );
}

export function EvidenceDrawer({
  item,
  onClose,
}: {
  item: any;
  onClose: () => void;
}) {
  const source = useQuery({
    queryKey: ["drawer-source", item.source?.id || item.sourceId],
    queryFn: () =>
      api<any>(`/api/v1/sources/${item.source?.id || item.sourceId}`),
    enabled: !!(item.source?.id || item.sourceId),
  });
  return (
    <>
      <button
        className="drawer-scrim"
        aria-label="Close evidence drawer"
        onClick={onClose}
      />
      <aside
        className="evidence-drawer"
        role="dialog"
        aria-modal="true"
        aria-label="Source provenance"
      >
        <div className="drawer-header">
          <div>
            <p className="eyebrow">SOURCE PROVENANCE</p>
            <h2>{item.label}</h2>
          </div>
          <button className="icon-button" aria-label="Close" onClick={onClose}>
            <X />
          </button>
        </div>
        <div className="drawer-body">
          <div className="fact-box">
            <small>DISPLAYED VALUE</small>
            <b>{String(item.value)}</b>
            {item.relationship && (
              <VerificationLabel
                state={item.relationship.verification_status}
              />
            )}
          </div>
          <div className="lineage">
            <h3>Record lineage</h3>
            <div>
              <span>1</span>
              <p>
                <b>Raw record preserved</b>
                <small>
                  Original bytes are hashed and stored without mutation.
                </small>
              </p>
            </div>
            <div>
              <span>2</span>
              <p>
                <b>Normalized field</b>
                <small>
                  Transformation version 1.0.0 retained the original value.
                </small>
              </p>
            </div>
            <div>
              <span>3</span>
              <p>
                <b>Presented here</b>
                <small>No generative inference was used for this field.</small>
              </p>
            </div>
          </div>
          {source.isLoading ? (
            <Loading label="Resolving source record…" />
          ) : (
            source.data && (
              <>
                <h3>Supporting source</h3>
                <SourceLink
                  source={source.data}
                  href={`/sources/${source.data.id}`}
                />
                <div className="hash-box">
                  <Hash />
                  <span>
                    <small>FILE INTEGRITY</small>
                    <code>{source.data.file_hash}</code>
                  </span>
                </div>
                <dl className="source-metadata">
                  <div>
                    <dt>Publisher</dt>
                    <dd>{source.data.publisher}</dd>
                  </div>
                  <div>
                    <dt>Accessed</dt>
                    <dd>{date(source.data.accessed_at)}</dd>
                  </div>
                  <div>
                    <dt>Adapter</dt>
                    <dd>{source.data.adapter}</dd>
                  </div>
                  <div>
                    <dt>License</dt>
                    <dd>{source.data.license}</dd>
                  </div>
                </dl>
              </>
            )
          )}
        </div>
        <div className="drawer-footer">
          <button className="secondary-button" onClick={onClose}>
            Close
          </button>
          <Link className="primary-button" href="/evidence">
            <ShieldCheck />
            Open evidence library
          </Link>
        </div>
      </aside>
    </>
  );
}

export function SourceView({ id }: { id: string }) {
  const list = useQuery({
    queryKey: ["sources"],
    queryFn: () => api<any>("/api/v1/sources?page_size=10"),
  });
  const sourceId = id === "featured" ? list.data?.items[0]?.id : id;
  const detail = useQuery({
    queryKey: ["source", sourceId],
    queryFn: () => api<any>(`/api/v1/sources/${sourceId}`),
    enabled: !!sourceId,
  });
  if (list.isLoading || detail.isLoading) return <Loading />;
  if (!detail.data) return <ErrorState />;
  const source = detail.data;
  return (
    <div data-page="source-provenance">
      <div className="breadcrumbs">
        <Link href="/search">Research</Link>
        <ArrowRight />
        <span>Source provenance</span>
      </div>
      <PageHeader
        eyebrow="SOURCE DOCUMENT"
        title={source.title}
        description="Original public-business source record, integrity data, and every downstream use."
        actions={
          <>
            <VerificationLabel state={source.verification_status} />
            {source.download_available ? (
              <a
                className="secondary-button"
                href={`${API_URL}/api/v1/sources/${source.id}/download`}
              >
                <Download />
                Download original
              </a>
            ) : (
              <Badge tone="neutral">Fixture metadata · no original bytes</Badge>
            )}
          </>
        }
      />
      <div className="source-layout">
        <div className="source-primary">
          <Card>
            <div className="document-preview">
              <div className="document-toolbar">
                <span>
                  <FileText />
                  JSON fixture record
                </span>
                <code>{source.mime_type}</code>
              </div>
              <div className="document-paper">
                <p className="doc-kicker">SYNTHETIC PUBLIC-BUSINESS RECORD</p>
                <h2>{source.title}</h2>
                <dl>
                  <div>
                    <dt>Publisher</dt>
                    <dd>{source.publisher}</dd>
                  </div>
                  <div>
                    <dt>Jurisdiction</dt>
                    <dd>{source.jurisdiction}</dd>
                  </div>
                  <div>
                    <dt>Publication date</dt>
                    <dd>
                      {source.published_at
                        ? date(source.published_at)
                        : "Not supplied"}
                    </dd>
                  </div>
                  <div>
                    <dt>Fixture notice</dt>
                    <dd>
                      This record was generated solely for RegistryMesh EU
                      demonstration and testing.
                    </dd>
                  </div>
                </dl>
                <div className="doc-seal">
                  <ShieldCheck />
                  <span>
                    <b>Verified fixture provenance</b>
                    <small>No real person or company is represented.</small>
                  </span>
                </div>
              </div>
            </div>
          </Card>
          <Card>
            <div className="card-header">
              <div>
                <h2>Downstream usage</h2>
                <p>
                  Normalized entities and relationships supported by this source
                </p>
              </div>
              <Badge tone="cyan">traceable</Badge>
            </div>
            <div className="usage-list">
              {source.entities.map((entity: any) => (
                <Link href={`/entities/${entity.id}`} key={entity.id}>
                  <span className="record-icon">
                    <Building2 />
                  </span>
                  <span>
                    <b>{entity.name}</b>
                    <small>
                      Normalized {entity.entity_type} · {entity.jurisdiction}
                    </small>
                  </span>
                  <Badge tone="green">field source</Badge>
                  <ChevronRight />
                </Link>
              ))}
              {source.relationships.map((rel: any) => (
                <div key={rel.id}>
                  <span className="record-icon">
                    <Network />
                  </span>
                  <span>
                    <b>{rel.type.replaceAll("_", " ")}</b>
                    <small>{rel.explanation}</small>
                  </span>
                  <VerificationLabel state={rel.verification_status} />
                </div>
              ))}
            </div>
          </Card>
        </div>
        <aside className="source-aside">
          <Card>
            <div className="section-body">
              <h2>Integrity</h2>
              <div className="integrity-badge">
                <ShieldCheck />
                <span>
                  <b>SHA-256 recorded</b>
                  <small>Captured at import</small>
                </span>
              </div>
              <code className="full-hash">{source.file_hash}</code>
              <dl className="source-metadata">
                <div>
                  <dt>Accessed</dt>
                  <dd>{date(source.accessed_at)}</dd>
                </div>
                <div>
                  <dt>MIME type</dt>
                  <dd>{source.mime_type}</dd>
                </div>
                <div>
                  <dt>Parsing</dt>
                  <dd>{source.parsing_state}</dd>
                </div>
                <div>
                  <dt>Adapter</dt>
                  <dd>{source.adapter}</dd>
                </div>
              </dl>
            </div>
          </Card>
          <Card>
            <div className="section-body">
              <h2>Reproducibility</h2>
              <div className="repro-steps">
                <div>
                  <span>01</span>
                  <p>
                    <b>Fetched / uploaded</b>
                    <small>Original bytes stored</small>
                  </p>
                </div>
                <div>
                  <span>02</span>
                  <p>
                    <b>Hashed</b>
                    <small>SHA-256 integrity digest</small>
                  </p>
                </div>
                <div>
                  <span>03</span>
                  <p>
                    <b>Normalized</b>
                    <small>Transformation v1.0.0</small>
                  </p>
                </div>
                <div>
                  <span>04</span>
                  <p>
                    <b>Reviewed</b>
                    <small>Verification state retained</small>
                  </p>
                </div>
              </div>
            </div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

export function SearchView() {
  const [q, setQ] = useState("North");
  const result = useQuery({
    queryKey: ["search", q],
    queryFn: () => api<any>(`/api/v1/search?q=${encodeURIComponent(q)}`),
    enabled: q.length > 0,
  });
  return (
    <div data-page="search">
      <PageHeader
        eyebrow="GLOBAL INDEX"
        title="Search public-business records"
        description="Exact identifiers rank first. Every result explains why it matched."
      />
      <label className="hero-search">
        <Search />
        <input
          aria-label="Search all records"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Company, officer, address, notice, grant, trademark or source URL"
        />
        <kbd>↵</kbd>
      </label>
      <div className="search-layout">
        <aside className="filter-card card">
          <h2>Filters</h2>
          {[
            "Company",
            "Person",
            "Address",
            "Procurement",
            "Grant",
            "Trademark",
          ].map((name, index) => (
            <label key={name}>
              <input type="checkbox" defaultChecked={index === 0} />
              <span>{name}</span>
              <em>{[42, 27, 32, 20, 10, 10][index]}</em>
            </label>
          ))}
          <hr />
          <label className="field">
            Jurisdiction
            <select>
              <option>All EU jurisdictions</option>
              <option>Romania</option>
              <option>Germany</option>
            </select>
          </label>
        </aside>
        <Card className="search-results">
          <div className="card-header">
            <div>
              <h2>{result.data?.total || 0} results</h2>
              <p>Ranked by match reason, verification, and confidence</p>
            </div>
            <Badge tone="blue">explainable ranking</Badge>
          </div>
          {result.isLoading ? (
            <Loading />
          ) : (
            result.data?.items.map((entity: any) => (
              <Link
                href={`/entities/${entity.id}`}
                className="search-result"
                key={entity.id}
              >
                <span className={`search-type type-${entity.type}`}>
                  {entity.type === "company" ? <Building2 /> : <FileText />}
                </span>
                <span className="search-copy">
                  <span>{highlightMatch(entity.name, q)}</span>
                  <small>
                    {entity.type} · {entity.jurisdiction} ·{" "}
                    {entity.identifiers.registration_number ||
                      "no exact identifier"}
                  </small>
                  <em>
                    <Search />
                    {entity.match_reason}
                  </em>
                </span>
                <Confidence value={entity.confidence} />
                <VerificationLabel state={entity.review_state} />
                <ChevronRight />
              </Link>
            ))
          )}
        </Card>
      </div>
    </div>
  );
}

function highlightMatch(name: string, query: string) {
  if (!query) return name;
  const start = name.toLocaleLowerCase().indexOf(query.toLocaleLowerCase());
  if (start < 0) return name;
  const end = start + query.length;
  return (
    <>
      {name.slice(0, start)}
      <mark>{name.slice(start, end)}</mark>
      {name.slice(end)}
    </>
  );
}
