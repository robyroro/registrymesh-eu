"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  Check,
  FileCheck2,
  Filter,
  Plus,
  Search,
  Users,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { can, Role } from "@/lib/roles";
import { Badge, Card, EmptyState, ErrorState, Loading, PageHeader } from "./ui";

type Investigation = {
  id: string;
  title: string;
  description: string;
  status: string;
  tags: string[];
  questions: string[];
  scope: string;
  evidence_count: number;
  updated_at: string;
  created_at: string;
};
type List = { items: Investigation[]; total: number };

export function InvestigationsView() {
  const params = useSearchParams();
  const [create, setCreate] = useState(params.get("create") === "1");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const me = useQuery({
    queryKey: ["me"],
    queryFn: () => api<any>("/api/v1/auth/me"),
  });
  const writable = me.data ? can(me.data.role as Role, "write") : false;
  const query = useQuery({
    queryKey: ["investigations", status],
    queryFn: () =>
      api<List>(`/api/v1/investigations${status ? `?status=${status}` : ""}`),
  });
  if (query.isLoading) return <Loading />;
  if (!query.data) return <ErrorState />;
  const visible = query.data.items.filter((item) =>
    `${item.title} ${item.description} ${item.tags.join(" ")}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );
  return (
    <div data-page="investigations">
      <PageHeader
        eyebrow="CASE MANAGEMENT"
        title="Investigations"
        description="Organize questions, entities, sources, evidence, and reproducible exports in one workspace."
        actions={
          writable ? (
            <button className="primary-button" onClick={() => setCreate(true)}>
              <Plus />
              New investigation
            </button>
          ) : (
            <Badge tone="neutral">Viewer · read only</Badge>
          )
        }
      />
      <div className="toolbar">
        <label className="toolbar-search">
          <Search />
          <input
            aria-label="Search investigations"
            placeholder="Search investigations…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="filter-select">
          <Filter />
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
          >
            <option value="">All statuses</option>
            <option value="active">Active</option>
            <option value="under_review">Under review</option>
            <option value="draft">Draft</option>
          </select>
        </label>
        <span className="result-count">{visible.length} investigations</span>
      </div>
      {visible.length ? (
        <div className="investigation-grid">
          {visible.map((item, index) => (
            <Link
              className="case-card card"
              href={`/investigations/${item.id}`}
              key={item.id}
            >
              <div className="case-top">
                <span className={`case-icon case-${index}`}>
                  <BookOpenCheck />
                </span>
                <Badge
                  tone={
                    item.status === "active"
                      ? "green"
                      : item.status.includes("review")
                        ? "amber"
                        : "neutral"
                  }
                >
                  {item.status.replaceAll("_", " ")}
                </Badge>
              </div>
              <h2>{item.title}</h2>
              <p>{item.description}</p>
              <div className="tag-list">
                {item.tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
              <div className="case-stats">
                <span>
                  <FileCheck2 />
                  {item.evidence_count} evidence items
                </span>
                <span>
                  <CalendarDays />
                  Updated {new Date(item.updated_at).toLocaleDateString()}
                </span>
              </div>
              <div className="case-footer">
                <span>
                  <Users />
                  Research workspace
                </span>
                <span>
                  Open investigation <ArrowRight />
                </span>
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <Card>
          <EmptyState
            title="No investigations match"
            description="Adjust the filters or create a new research workspace."
          />
        </Card>
      )}
      {create && writable && <CreateDialog onClose={() => setCreate(false)} />}
    </div>
  );
}

function CreateDialog({ onClose }: { onClose: () => void }) {
  const client = useQueryClient();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [question, setQuestion] = useState("");
  const mutation = useMutation({
    mutationFn: () =>
      api<{ id: string }>("/api/v1/investigations", {
        method: "POST",
        body: JSON.stringify({
          title,
          description,
          status: "draft",
          tags: ["new-research"],
          questions: question ? [question] : [],
          scope: "Public-business records selected by the investigator.",
        }),
      }),
    onSuccess: (data) => {
      client.invalidateQueries({ queryKey: ["investigations"] });
      router.push(`/investigations/${data.id}`);
    },
  });
  return (
    <div
      className="dialog-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-title"
      >
        <div className="dialog-header">
          <div>
            <p className="eyebrow">NEW RESEARCH SPACE</p>
            <h2 id="create-title">Create an investigation</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X />
          </button>
        </div>
        <div className="dialog-body">
          <label className="field">
            Title
            <input
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Procurement relationship review"
            />
          </label>
          <label className="field">
            Description
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the purpose and boundaries…"
            />
          </label>
          <label className="field">
            Primary research question
            <input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="What public-record connection are you verifying?"
            />
          </label>
          <div className="ethics-callout">
            <Check />
            <p>
              <b>Research responsibility</b>
              <span>
                Keep scope lawful, source-backed, and proportionate. Suggestions
                require human review.
              </span>
            </p>
          </div>
          {mutation.error && (
            <div className="alert alert-danger" role="alert">
              {mutation.error.message}
            </div>
          )}
        </div>
        <div className="dialog-footer">
          <button className="secondary-button" onClick={onClose}>
            Cancel
          </button>
          <button
            className="primary-button"
            disabled={title.length < 3 || mutation.isPending}
            onClick={() => mutation.mutate()}
          >
            {mutation.isPending ? "Creating…" : "Create investigation"}
            <ArrowRight />
          </button>
        </div>
      </section>
    </div>
  );
}

export function InvestigationOverview({ id }: { id: string }) {
  const client = useQueryClient();
  const list = useQuery({
    queryKey: ["investigations"],
    queryFn: () => api<List>("/api/v1/investigations"),
  });
  const resolvedId = id === "featured" ? list.data?.items[0]?.id : id;
  const detail = useQuery({
    queryKey: ["investigation", resolvedId],
    queryFn: () => api<any>(`/api/v1/investigations/${resolvedId}`),
    enabled: !!resolvedId,
  });
  const notes = useQuery({
    queryKey: ["notes", resolvedId],
    queryFn: () => api<any>(`/api/v1/notes?investigation_id=${resolvedId}`),
    enabled: !!resolvedId,
  });
  const [note, setNote] = useState("");
  const saveNote = useMutation({
    mutationFn: () =>
      api("/api/v1/notes", {
        method: "POST",
        body: JSON.stringify({
          investigation_id: resolvedId,
          markdown: note,
          tags: ["investigator-note"],
        }),
      }),
    onSuccess: () => {
      setNote("");
      client.invalidateQueries({ queryKey: ["notes", resolvedId] });
    },
  });
  if (list.isLoading || detail.isLoading) return <Loading />;
  if (!detail.data) return <ErrorState />;
  const item = detail.data;
  const tabs = [
    ["Overview", "#overview"],
    ["Evidence", `/evidence?investigation_id=${item.id}`],
    ["Graph", "/graph"],
    ["Timeline", "/timeline"],
    ["Notes", "#notes"],
    ["Reports", "/reports"],
    ["Activity", "#activity"],
  ];
  return (
    <div data-page="investigation-overview">
      <div className="breadcrumbs">
        <Link href="/investigations">Investigations</Link>
        <ArrowRight />
        <span>{item.title}</span>
      </div>
      <PageHeader
        eyebrow="INVESTIGATION"
        title={item.title}
        description={item.description}
        actions={
          <>
            <Badge tone={item.status === "active" ? "green" : "amber"}>
              {item.status.replaceAll("_", " ")}
            </Badge>
            <Link
              className="primary-button"
              href={`/reports?investigation_id=${item.id}`}
            >
              <FileCheck2 />
              Build report
            </Link>
          </>
        }
      />
      <nav className="tabs" aria-label="Investigation sections">
        {tabs.map(([tab, href], index) => (
          <Link className={index === 0 ? "active" : ""} href={href} key={tab}>
            {tab}
            {tab === "Evidence" && <em>{item.evidence.length}</em>}
          </Link>
        ))}
      </nav>
      <div className="overview-grid" id="overview">
        <div className="overview-primary">
          <Card>
            <div className="section-body">
              <p className="eyebrow">SCOPE</p>
              <h2>Research boundaries</h2>
              <p className="lead-copy">{item.scope}</p>
              <div className="tag-list">
                {item.tags.map((tag: string) => (
                  <span key={tag}>{tag}</span>
                ))}
              </div>
            </div>
          </Card>
          <Card>
            <div className="section-body">
              <p className="eyebrow">QUESTIONS</p>
              <h2>What this investigation is testing</h2>
              <ol className="question-list">
                {item.questions.map((q: string, index: number) => (
                  <li key={q}>
                    <span>{index + 1}</span>
                    <p>{q}</p>
                    <Badge tone="blue">open</Badge>
                  </li>
                ))}
              </ol>
            </div>
          </Card>
          <Card>
            <div className="card-header">
              <div>
                <h2>Evidence highlights</h2>
                <p>Saved excerpts with source-level traceability</p>
              </div>
              <Link
                href={`/evidence?investigation_id=${item.id}`}
                className="text-link"
              >
                Open library <ArrowRight />
              </Link>
            </div>
            <div className="evidence-preview">
              {item.evidence.map((e: any) => (
                <div key={e.id}>
                  <span className="record-icon">
                    <FileCheck2 />
                  </span>
                  <span>
                    <b>{e.title}</b>
                    <small>{e.excerpt}</small>
                  </span>
                  <Badge tone="green">{e.review_status}</Badge>
                </div>
              ))}
            </div>
          </Card>
          <div id="notes">
            <Card>
              <div className="card-header">
                <div>
                  <h2>Investigator notes</h2>
                  <p>
                    Markdown is retained as source text and rendered safely
                    without raw HTML
                  </p>
                </div>
                <Badge tone="blue">{notes.data?.items.length || 0} notes</Badge>
              </div>
              <div className="note-list">
                {notes.data?.items.map((entry: any) => (
                  <article key={entry.id}>
                    <pre>{entry.markdown}</pre>
                    <small>
                      {entry.author} · revision {entry.revision}
                    </small>
                  </article>
                ))}
              </div>
              <form
                className="note-compose"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (note.trim()) saveNote.mutate();
                }}
              >
                <label className="field">
                  Add note
                  <textarea
                    value={note}
                    onChange={(event) => setNote(event.target.value)}
                    rows={3}
                    placeholder="Record context, uncertainty, or a follow-up question…"
                  />
                </label>
                <button
                  className="primary-button"
                  disabled={!note.trim() || saveNote.isPending}
                >
                  {saveNote.isPending ? "Saving…" : "Save note"}
                </button>
              </form>
            </Card>
          </div>
        </div>
        <aside className="overview-aside">
          <Card>
            <div className="section-body">
              <h2>Investigation health</h2>
              <div className="health-score">
                <b>92</b>
                <span>
                  /100<small>Strong provenance coverage</small>
                </span>
              </div>
              <dl className="health-list">
                <div>
                  <dt>Sources verified</dt>
                  <dd>96%</dd>
                </div>
                <div>
                  <dt>Relationships sourced</dt>
                  <dd>100%</dd>
                </div>
                <div>
                  <dt>Open suggestions</dt>
                  <dd className="amber-text">2</dd>
                </div>
              </dl>
            </div>
          </Card>
          <div id="activity">
            <Card>
              <div className="section-body">
                <h2>Workspace activity</h2>
                <div className="mini-timeline">
                  <div>
                    <i />
                    <span>
                      <b>Evidence excerpt reviewed</b>
                      <small>Today · Alex Researcher</small>
                    </span>
                  </div>
                  <div>
                    <i />
                    <span>
                      <b>Graph view saved</b>
                      <small>Yesterday · Ruxandra Reviewer</small>
                    </span>
                  </div>
                  <div>
                    <i />
                    <span>
                      <b>Fixture import normalized</b>
                      <small>2 days ago · System</small>
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </aside>
      </div>
    </div>
  );
}
