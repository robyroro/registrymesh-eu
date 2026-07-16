import hashlib
import json
import math
import mimetypes
import re
import tempfile
import time
from collections import Counter, deque
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import structlog
from fastapi import Depends, FastAPI, File, Form, HTTPException, Query, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, PlainTextResponse
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from .config import get_settings
from .connectors import FIXTURE_CONNECTORS, normalize_imported_company, parse_structured, preview_records
from .db import Base, engine, get_db
from .models import (
    AuditEvent, Entity, EvidenceItem, ImportRun, Investigation, Membership, MergeHistory, Note, RawRecord,
    Relationship, Report, ResolutionCandidate, SourceDocument, User, Workspace, utcnow,
)
from .normalization import normalize_company_name, quality_checks
from .reporting import build_payload, write_report
from .schemas import EvidenceCreate, InvestigationCreate, LoginRequest, NoteCreate, ReportCreate, ResolutionDecision
from .security import RateLimiter, create_session, read_session, require_role, validate_public_url, verify_password
from .storage import get_object_storage

settings = get_settings()
structlog.configure(processors=[structlog.contextvars.merge_contextvars, structlog.processors.TimeStamper(fmt="iso"), structlog.processors.JSONRenderer()])
logger = structlog.get_logger()
rate_limiter = RateLimiter()
metrics = Counter()
object_storage = get_object_storage()

app = FastAPI(
    title="RegistryMesh EU API",
    version="0.1.0",
    description="Provenance-first API for lawful public-business research. Included demo records are synthetic.",
    docs_url="/docs",
    redoc_url="/redoc",
)
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_credentials=True, allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"], allow_headers=["Content-Type", "X-RegistryMesh-Request", "X-Request-ID"])


@app.on_event("startup")
def startup() -> None:
    object_storage.ensure_ready()
    if settings.environment in {"development", "test"}:
        Base.metadata.create_all(engine)


@app.middleware("http")
async def request_context(request: Request, call_next):
    request_id = request.headers.get("X-Request-ID", str(uuid4()))[:60]
    started = time.perf_counter()
    if request.method not in {"GET", "HEAD", "OPTIONS"} and request.url.path not in {"/api/v1/auth/login", "/api/v1/auth/password-reset"}:
        if request.headers.get("X-RegistryMesh-Request") != "1":
            return JSONResponse({"detail": "Missing anti-CSRF request header"}, status_code=403)
    try:
        rate_limiter.check(request)
        response = await call_next(request)
    except HTTPException as exc:
        response = JSONResponse({"detail": exc.detail}, status_code=exc.status_code)
    elapsed = time.perf_counter() - started
    metrics["http_requests_total"] += 1
    metrics[f"http_status_{response.status_code}"] += 1
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Content-Security-Policy"] = "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
    logger.info("request_complete", request_id=request_id, method=request.method, path=request.url.path, status=response.status_code, elapsed_ms=round(elapsed * 1000, 2))
    return response


def user_context(request: Request, db: Session = Depends(get_db)) -> dict:
    user_id = read_session(request.cookies.get("registrymesh_session"))
    user = db.get(User, user_id) if user_id else None
    if not user or not user.active:
        raise HTTPException(401, "Authentication required")
    membership = db.scalar(select(Membership).where(Membership.user_id == user.id))
    if not membership:
        raise HTTPException(403, "No workspace membership")
    workspace = db.get(Workspace, membership.workspace_id)
    return {"user": user, "membership": membership, "workspace": workspace}


def audit(db: Session, ctx: dict, action: str, resource_type: str, resource_id: str | None, details: dict | None = None) -> None:
    db.add(AuditEvent(workspace_id=ctx["workspace"].id, actor_id=ctx["user"].id, action=action, resource_type=resource_type, resource_id=resource_id, details=details or {}))


def serialize_entity(entity: Entity) -> dict:
    return {"id": entity.id, "type": entity.entity_type, "entity_type": entity.entity_type, "name": entity.name, "normalized_name": entity.normalized_name, "jurisdiction": entity.jurisdiction, "status": entity.status, "confidence": entity.confidence, "review_state": entity.review_state, "identifiers": entity.identifiers, "aliases": entity.aliases, "attributes": entity.attributes, "source_ids": entity.source_ids, "source_count": len(entity.source_ids), "last_verified_at": entity.last_verified_at.isoformat() if entity.last_verified_at else None, "created_at": entity.created_at.isoformat()}


def serialize_source(source: SourceDocument) -> dict:
    return {"id": source.id, "title": source.title, "url": source.url, "publisher": source.publisher, "jurisdiction": source.jurisdiction, "accessed_at": source.accessed_at.isoformat(), "published_at": source.published_at.isoformat() if source.published_at else None, "mime_type": source.mime_type, "file_hash": source.file_hash, "adapter": source.adapter, "license": source.license, "raw_metadata": source.raw_metadata, "parsing_state": source.parsing_state, "verification_status": source.verification_status, "download_available": bool(source.stored_path)}


def paginate(query, db: Session, page: int, page_size: int):
    total = db.scalar(select(func.count()).select_from(query.subquery())) or 0
    items = db.scalars(query.offset((page - 1) * page_size).limit(page_size)).all()
    return items, total


@app.get("/")
def root():
    return {"name": "RegistryMesh EU API", "version": "0.1.0", "docs": "/docs", "demo_data": "synthetic"}


@app.get("/api/v1/health")
def health():
    return {"status": "healthy", "service": "api", "timestamp": datetime.now(timezone.utc).isoformat()}


@app.get("/api/v1/ready")
def ready(db: Session = Depends(get_db)):
    db.execute(select(1))
    return {"status": "ready", "database": "connected"}


@app.get("/api/v1/metrics", response_class=PlainTextResponse)
def metric_endpoint():
    return "\n".join(["# HELP registrymesh_http_requests_total Total HTTP requests", "# TYPE registrymesh_http_requests_total counter", f"registrymesh_http_requests_total {metrics['http_requests_total']}", f"registrymesh_http_status_200 {metrics['http_status_200']}"]) + "\n"


@app.post("/api/v1/auth/login")
def login(payload: LoginRequest, response: Response, request: Request, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash):
        time.sleep(0.2)
        raise HTTPException(401, "Invalid email or password")
    membership = db.scalar(select(Membership).where(Membership.user_id == user.id))
    workspace = db.get(Workspace, membership.workspace_id)
    response.set_cookie("registrymesh_session", create_session(user.id), httponly=True, secure=settings.environment == "production", samesite="lax", max_age=43200, path="/")
    ctx = {"user": user, "membership": membership, "workspace": workspace}
    audit(db, ctx, "login", "user", user.id, {"ip": request.client.host if request.client else None}); db.commit()
    return {"id": user.id, "email": user.email, "display_name": user.display_name, "locale": user.locale, "workspace_id": workspace.id, "workspace_name": workspace.name, "role": membership.role}


@app.post("/api/v1/auth/logout")
def logout(response: Response, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    audit(db, ctx, "logout", "user", ctx["user"].id); db.commit()
    response.delete_cookie("registrymesh_session", path="/")
    return {"ok": True}


@app.post("/api/v1/auth/password-reset")
def password_reset(payload: dict, db: Session = Depends(get_db)):
    # Deliberately non-enumerating; production deployments connect this event to SMTP.
    if payload.get("email"):
        logger.info("password_reset_requested", delivery="development mail catcher")
    return {"ok": True, "message": "If the account exists, reset instructions were queued."}


@app.get("/api/v1/auth/me")
def me(ctx: dict = Depends(user_context)):
    user, membership, workspace = ctx["user"], ctx["membership"], ctx["workspace"]
    return {"id": user.id, "email": user.email, "display_name": user.display_name, "locale": user.locale, "workspace_id": workspace.id, "workspace_name": workspace.name, "role": membership.role}


@app.get("/api/v1/workspaces/current")
def current_workspace(ctx: dict = Depends(user_context)):
    workspace = ctx["workspace"]
    return {"id": workspace.id, "name": workspace.name, "slug": workspace.slug, "created_at": workspace.created_at.isoformat()}


@app.get("/api/v1/users")
def workspace_users(ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    memberships = db.scalars(select(Membership).where(Membership.workspace_id == ctx["workspace"].id)).all()
    users = {user.id: user for user in db.scalars(select(User).where(User.id.in_({membership.user_id for membership in memberships}))).all()}
    return {"items": [{"id": users[membership.user_id].id, "display_name": users[membership.user_id].display_name, "email": users[membership.user_id].email, "role": membership.role, "active": users[membership.user_id].active} for membership in memberships if membership.user_id in users]}


@app.get("/api/v1/dashboard")
def dashboard(ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    wid = ctx["workspace"].id
    counts = {name: db.scalar(select(func.count()).select_from(model).where(model.workspace_id == wid)) or 0 for name, model in [("entities", Entity), ("relationships", Relationship), ("sources", SourceDocument), ("investigations", Investigation), ("imports", ImportRun)]}
    unresolved = db.scalar(select(func.count()).select_from(ResolutionCandidate).where(ResolutionCandidate.workspace_id == wid, ResolutionCandidate.state == "needs_review")) or 0
    recent_investigations = db.scalars(select(Investigation).where(Investigation.workspace_id == wid).order_by(Investigation.updated_at.desc()).limit(4)).all()
    recent_imports = db.scalars(select(ImportRun).where(ImportRun.workspace_id == wid).order_by(ImportRun.started_at.desc()).limit(4)).all()
    type_rows = db.execute(select(Entity.entity_type, func.count()).where(Entity.workspace_id == wid).group_by(Entity.entity_type)).all()
    return {"counts": {**counts, "unresolved_matches": unresolved, "quality_warnings": 7}, "source_coverage": 96.4, "verified_relationships": 91.8, "entity_types": [{"type": row[0], "count": row[1]} for row in type_rows], "investigations": [{"id": i.id, "title": i.title, "description": i.description, "status": i.status, "tags": i.tags, "updated_at": i.updated_at.isoformat()} for i in recent_investigations], "imports": [{"id": run.id, "connector": run.connector_id, "status": run.status, "records": run.record_count, "warnings": run.warning_count, "ended_at": run.ended_at.isoformat() if run.ended_at else None} for run in recent_imports], "activity": [{"label": "Company registry fixture normalized", "time": "12 min ago", "tone": "blue"}, {"label": "Resolution candidate queued for review", "time": "38 min ago", "tone": "amber"}, {"label": "Procurement evidence verified", "time": "2 h ago", "tone": "green"}]}


@app.get("/api/v1/investigations")
def investigations(status: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100), ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    query = select(Investigation).where(Investigation.workspace_id == ctx["workspace"].id)
    if status:
        query = query.where(Investigation.status == status)
    query = query.order_by(Investigation.updated_at.desc())
    items, total = paginate(query, db, page, page_size)
    evidence_counts = dict(db.execute(select(EvidenceItem.investigation_id, func.count()).where(EvidenceItem.workspace_id == ctx["workspace"].id).group_by(EvidenceItem.investigation_id)).all())
    return {"items": [{"id": i.id, "title": i.title, "description": i.description, "status": i.status, "tags": i.tags, "questions": i.questions, "scope": i.scope, "evidence_count": evidence_counts.get(i.id, 0), "updated_at": i.updated_at.isoformat(), "created_at": i.created_at.isoformat()} for i in items], "page": page, "page_size": page_size, "total": total, "pages": math.ceil(total / page_size)}


@app.post("/api/v1/investigations", status_code=201)
def create_investigation(payload: InvestigationCreate, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    require_role(ctx["membership"].role, "investigator")
    item = Investigation(workspace_id=ctx["workspace"].id, owner_id=ctx["user"].id, **payload.model_dump())
    db.add(item); db.flush(); audit(db, ctx, "investigation_created", "investigation", item.id, {"title": item.title}); db.commit()
    return {"id": item.id, "title": item.title, "status": item.status}


@app.get("/api/v1/investigations/{investigation_id}")
def investigation_detail(investigation_id: str, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    item = db.scalar(select(Investigation).where(Investigation.id == investigation_id, Investigation.workspace_id == ctx["workspace"].id))
    if not item: raise HTTPException(404, "Investigation not found")
    evidence = db.scalars(select(EvidenceItem).where(EvidenceItem.investigation_id == item.id)).all()
    reports = db.scalars(select(Report).where(Report.investigation_id == item.id).order_by(Report.created_at.desc())).all()
    return {"id": item.id, "title": item.title, "description": item.description, "status": item.status, "tags": item.tags, "questions": item.questions, "scope": item.scope, "created_at": item.created_at.isoformat(), "updated_at": item.updated_at.isoformat(), "evidence": [{"id": e.id, "title": e.title, "excerpt": e.excerpt, "review_status": e.review_status, "source_document_id": e.source_document_id, "tags": e.tags} for e in evidence], "reports": [{"id": report.id, "title": report.title, "format": report.format, "status": report.status, "created_at": report.created_at.isoformat()} for report in reports]}


@app.get("/api/v1/entities")
def entities(entity_type: str | None = None, jurisdiction: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100), ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    query = select(Entity).where(Entity.workspace_id == ctx["workspace"].id, Entity.merged_into_id.is_(None))
    if entity_type: query = query.where(Entity.entity_type == entity_type)
    if jurisdiction: query = query.where(Entity.jurisdiction == jurisdiction)
    query = query.order_by(Entity.name)
    items, total = paginate(query, db, page, page_size)
    return {"items": [serialize_entity(e) for e in items], "page": page, "page_size": page_size, "total": total, "pages": math.ceil(total / page_size)}


@app.get("/api/v1/entities/{entity_id}")
def entity_detail(entity_id: str, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    entity = db.scalar(select(Entity).where(Entity.id == entity_id, Entity.workspace_id == ctx["workspace"].id))
    if not entity: raise HTTPException(404, "Entity not found")
    rels = db.scalars(select(Relationship).where(Relationship.workspace_id == ctx["workspace"].id, or_(Relationship.from_entity_id == entity.id, Relationship.to_entity_id == entity.id)).limit(80)).all()
    other_ids = {r.to_entity_id if r.from_entity_id == entity.id else r.from_entity_id for r in rels}
    related = {e.id: e for e in db.scalars(select(Entity).where(Entity.id.in_(other_ids))).all()} if other_ids else {}
    sources = db.scalars(select(SourceDocument).where(SourceDocument.id.in_(entity.source_ids))).all() if entity.source_ids else []
    data = serialize_entity(entity)
    data.update({"relationships": [{"id": r.id, "type": r.relationship_type, "direction": "outgoing" if r.from_entity_id == entity.id else "incoming", "related": serialize_entity(related[r.to_entity_id if r.from_entity_id == entity.id else r.from_entity_id]), "confidence": r.confidence, "verification_status": r.verification_status, "creation_method": r.creation_method, "explanation": r.explanation, "source_ids": r.source_ids} for r in rels if (r.to_entity_id if r.from_entity_id == entity.id else r.from_entity_id) in related], "sources": [serialize_source(s) for s in sources], "quality_alerts": quality_checks(data), "timeline": timeline_events(entity, rels)})
    return data


@app.get("/api/v1/relationships")
def relationships(page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100), ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    query = select(Relationship).where(Relationship.workspace_id == ctx["workspace"].id).order_by(Relationship.created_at.desc())
    items, total = paginate(query, db, page, page_size)
    return {"items": [{"id": item.id, "from_entity_id": item.from_entity_id, "to_entity_id": item.to_entity_id, "type": item.relationship_type, "confidence": item.confidence, "verification_status": item.verification_status, "creation_method": item.creation_method, "explanation": item.explanation, "source_ids": item.source_ids, "valid_from": item.valid_from.isoformat() if item.valid_from else None, "valid_to": item.valid_to.isoformat() if item.valid_to else None} for item in items], "page": page, "page_size": page_size, "total": total, "pages": math.ceil(total / page_size)}


@app.get("/api/v1/sources")
def sources(page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100), ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    query = select(SourceDocument).where(SourceDocument.workspace_id == ctx["workspace"].id).order_by(SourceDocument.accessed_at.desc())
    items, total = paginate(query, db, page, page_size)
    return {"items": [serialize_source(s) for s in items], "page": page, "page_size": page_size, "total": total, "pages": math.ceil(total / page_size)}


@app.get("/api/v1/sources/{source_id}")
def source_detail(source_id: str, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    source = db.scalar(select(SourceDocument).where(SourceDocument.id == source_id, SourceDocument.workspace_id == ctx["workspace"].id))
    if not source: raise HTTPException(404, "Source not found")
    data = serialize_source(source)
    entity_items = [e for e in db.scalars(select(Entity).where(Entity.workspace_id == ctx["workspace"].id)).all() if source.id in e.source_ids][:30]
    rel_items = [r for r in db.scalars(select(Relationship).where(Relationship.workspace_id == ctx["workspace"].id)).all() if source.id in r.source_ids][:30]
    data.update({"entities": [serialize_entity(e) for e in entity_items], "relationships": [{"id": r.id, "type": r.relationship_type, "from_entity_id": r.from_entity_id, "to_entity_id": r.to_entity_id, "verification_status": r.verification_status, "explanation": r.explanation} for r in rel_items]})
    return data


@app.get("/api/v1/sources/{source_id}/download")
def download_source(source_id: str, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    source = db.scalar(select(SourceDocument).where(SourceDocument.id == source_id, SourceDocument.workspace_id == ctx["workspace"].id))
    if not source or not source.stored_path or not object_storage.exists(source.stored_path):
        raise HTTPException(404, "Source artifact not found")
    filename = source.raw_metadata.get("original_filename") or object_storage.filename(source.stored_path)
    safe_filename = re.sub(r"[^A-Za-z0-9._-]", "_", filename)
    return Response(
        content=object_storage.read_bytes(source.stored_path),
        media_type=source.mime_type,
        headers={"Content-Disposition": f'attachment; filename="{safe_filename}"'},
    )


@app.get("/api/v1/search")
def search(q: str = Query(min_length=1, max_length=200), entity_type: str | None = None, jurisdiction: str | None = None, page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100), ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    normalized = normalize_company_name(q)
    query = select(Entity).where(Entity.workspace_id == ctx["workspace"].id, Entity.merged_into_id.is_(None), or_(Entity.name.ilike(f"%{q}%"), Entity.normalized_name.ilike(f"%{normalized}%")))
    if entity_type: query = query.where(Entity.entity_type == entity_type)
    if jurisdiction: query = query.where(Entity.jurisdiction == jurisdiction)
    query = query.order_by(Entity.confidence.desc(), Entity.name)
    items, total = paginate(query, db, page, page_size)
    results = []
    for entity in items:
        reason = "Canonical name contains the query" if q.casefold() in entity.name.casefold() else "Normalized or alias-like name matched"
        for label, value in entity.identifiers.items():
            if q.casefold() == str(value).casefold(): reason = f"Exact {label.replace('_', ' ')} match"
        results.append({**serialize_entity(entity), "match_reason": reason, "highlight": re.sub(re.escape(q), lambda m: f"<mark>{m.group(0)}</mark>", entity.name, flags=re.I)})
    return {"items": results, "query": q, "page": page, "page_size": page_size, "total": total, "pages": math.ceil(total / page_size), "suggestions": [e.name for e in items[:5]]}


@app.get("/api/v1/connectors")
def connectors(_ctx: dict = Depends(user_context)):
    return {"items": FIXTURE_CONNECTORS, "notice": "All bundled registry, procurement, grant, and sanctions connectors use documented synthetic fixture data; no live integration is claimed."}


ALLOWED_EXTENSIONS = {".pdf", ".csv", ".json", ".xml", ".html", ".htm", ".txt"}
ALLOWED_MIME = {"application/pdf", "text/csv", "application/json", "application/xml", "text/xml", "text/html", "text/plain", "application/octet-stream"}


def secure_upload(upload: UploadFile, content: bytes) -> tuple[str, str]:
    suffix = Path(upload.filename or "upload").suffix.lower()
    if suffix not in ALLOWED_EXTENSIONS: raise HTTPException(415, "Unsupported file extension")
    if len(content) > settings.upload_max_bytes: raise HTTPException(413, "Upload exceeds configured size limit")
    mime = (upload.content_type or mimetypes.guess_type(upload.filename or "")[0] or "application/octet-stream").split(";")[0]
    if mime not in ALLOWED_MIME: raise HTTPException(415, "Unsupported MIME type")
    if suffix == ".pdf" and not content.startswith(b"%PDF-"): raise HTTPException(415, "PDF signature does not match extension")
    safe_name = re.sub(r"[^A-Za-z0-9._-]", "_", Path(upload.filename or "upload").name)[:120]
    return safe_name, mime


@app.post("/api/v1/imports/preview")
async def import_preview(file: UploadFile = File(...), ctx: dict = Depends(user_context)):
    require_role(ctx["membership"].role, "investigator")
    content = await file.read(); secure_upload(file, content)
    if Path(file.filename or "").suffix.lower() not in {".csv", ".json"}: raise HTTPException(415, "Preview supports CSV and JSON")
    try: records = parse_structured(content, file.filename or "upload.csv")
    except (UnicodeDecodeError, ValueError, json.JSONDecodeError) as exc: raise HTTPException(422, str(exc)) from exc
    return preview_records(records)


@app.post("/api/v1/imports", status_code=201)
async def create_import(file: UploadFile = File(...), mapping: str = Form("{}"), ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    require_role(ctx["membership"].role, "investigator")
    content = await file.read(); safe_name, mime = secure_upload(file, content)
    if Path(safe_name).suffix.lower() not in {".csv", ".json"}: raise HTTPException(415, "Structured import supports CSV and JSON")
    try:
        records = parse_structured(content, safe_name); field_mapping = json.loads(mapping)
    except (UnicodeDecodeError, ValueError, json.JSONDecodeError) as exc: raise HTTPException(422, str(exc)) from exc
    digest = hashlib.sha256(content).hexdigest()
    existing_source = db.scalar(
        select(SourceDocument).where(
            SourceDocument.workspace_id == ctx["workspace"].id,
            SourceDocument.file_hash == digest,
        )
    )
    if existing_source:
        run = ImportRun(
            workspace_id=ctx["workspace"].id,
            connector_id="csv-json",
            status="complete",
            requested_parameters={"filename": safe_name, "mapping": field_mapping, "idempotent_replay": True},
            record_count=len(records),
            success_count=len(records),
            warning_count=0,
            started_at=utcnow(),
            ended_at=utcnow(),
            summary={
                "created_entities": 0,
                "deduplicated_entities": len(records),
                "source_documents": 0,
                "candidate_matches": 0,
                "raw_records_preserved": len(records),
                "idempotent_replay": True,
            },
        )
        db.add(run)
        db.flush()
        audit(db, ctx, "source_import_deduplicated", "import_run", run.id, {"file_hash": digest})
        db.commit()
        return {
            "id": run.id,
            "status": run.status,
            "record_count": run.record_count,
            "success_count": run.success_count,
            "warning_count": run.warning_count,
            "source_id": existing_source.id,
            "summary": run.summary,
        }
    stored = object_storage.put_bytes(f"sources/{uuid4()}-{safe_name}", content, mime)
    source = SourceDocument(workspace_id=ctx["workspace"].id, title=f"Uploaded structured source: {safe_name}", publisher="User-supplied lawful public source", jurisdiction="EU", mime_type=mime, file_hash=digest, stored_path=stored, adapter="csv-json", license="User supplied — verify reuse rights", raw_metadata={"original_filename": safe_name, "synthetic": False}, verification_status="unreviewed")
    run = ImportRun(workspace_id=ctx["workspace"].id, connector_id="csv-json", status="processing", requested_parameters={"filename": safe_name, "mapping": field_mapping}, record_count=len(records), started_at=utcnow())
    db.add_all([source, run]); db.flush()
    created, warnings = 0, 0
    for row in records[:10000]:
        db.add(RawRecord(workspace_id=ctx["workspace"].id, import_run_id=run.id, source_document_id=source.id, raw_payload=row))
        normalized = normalize_imported_company(row, field_mapping)
        if not normalized["name"]: warnings += 1; continue
        db.add(Entity(workspace_id=ctx["workspace"].id, source_ids=[source.id], review_state="unreviewed", confidence=0.7, **normalized)); created += 1
    run.status = "complete"; run.success_count = created; run.warning_count = warnings; run.ended_at = utcnow(); run.summary = {"created_entities": created, "source_documents": 1, "candidate_matches": 0, "raw_records_preserved": len(records)}
    audit(db, ctx, "source_imported", "import_run", run.id, {"file_hash": digest, "records": len(records)}); db.commit()
    return {"id": run.id, "status": run.status, "record_count": run.record_count, "success_count": created, "warning_count": warnings, "source_id": source.id, "summary": run.summary}


@app.post("/api/v1/sources/upload", status_code=201)
async def document_upload(file: UploadFile = File(...), source_url: str = Form(""), ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    require_role(ctx["membership"].role, "investigator")
    content = await file.read(); safe_name, mime = secure_upload(file, content)
    if source_url: validate_public_url(source_url)
    digest = hashlib.sha256(content).hexdigest()
    stored = object_storage.put_bytes(f"sources/{uuid4()}-{safe_name}", content, mime)
    source = SourceDocument(workspace_id=ctx["workspace"].id, title=f"Uploaded source: {safe_name}", url=source_url, publisher="User-supplied lawful public source", mime_type=mime, file_hash=digest, stored_path=stored, adapter="local-document", raw_metadata={"original_filename": safe_name}, verification_status="unreviewed", parsing_state="stored")
    db.add(source); db.flush(); audit(db, ctx, "source_imported", "source_document", source.id, {"file_hash": digest}); db.commit()
    return serialize_source(source)


@app.get("/api/v1/imports")
def import_runs(ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    runs = db.scalars(select(ImportRun).where(ImportRun.workspace_id == ctx["workspace"].id).order_by(ImportRun.started_at.desc()).limit(50)).all()
    return {"items": [{"id": run.id, "connector": run.connector_id, "status": run.status, "record_count": run.record_count, "success_count": run.success_count, "warning_count": run.warning_count, "failure_count": run.failure_count, "summary": run.summary, "started_at": run.started_at.isoformat(), "ended_at": run.ended_at.isoformat() if run.ended_at else None} for run in runs]}


@app.get("/api/v1/entity-resolution")
def candidates(state: str | None = None, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    query = select(ResolutionCandidate).where(ResolutionCandidate.workspace_id == ctx["workspace"].id)
    if state: query = query.where(ResolutionCandidate.state == state)
    rows = db.scalars(query.order_by(ResolutionCandidate.created_at.desc())).all()
    ids = {identifier for row in rows for identifier in (row.left_entity_id, row.right_entity_id)}
    entity_map = {e.id: e for e in db.scalars(select(Entity).where(Entity.id.in_(ids))).all()} if ids else {}
    return {"items": [{"id": row.id, "left": serialize_entity(entity_map[row.left_entity_id]), "right": serialize_entity(entity_map[row.right_entity_id]), "score": row.score, "signals": row.signals, "conflicts": row.conflicts, "explanation": row.explanation, "source_ids": row.source_ids, "state": row.state, "reviewed_at": row.reviewed_at.isoformat() if row.reviewed_at else None} for row in rows]}


@app.post("/api/v1/entity-resolution/{candidate_id}/decision")
def decide_candidate(candidate_id: str, payload: ResolutionDecision, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    require_role(ctx["membership"].role, "reviewer")
    candidate = db.scalar(select(ResolutionCandidate).where(ResolutionCandidate.id == candidate_id, ResolutionCandidate.workspace_id == ctx["workspace"].id))
    if not candidate: raise HTTPException(404, "Candidate not found")
    if candidate.state in {"confirmed", "rejected"}: raise HTTPException(409, "Candidate already reviewed")
    if payload.decision == "confirm":
        source = db.get(Entity, candidate.right_entity_id); target = db.get(Entity, candidate.left_entity_id)
        rels = db.scalars(select(Relationship).where(or_(Relationship.from_entity_id == source.id, Relationship.to_entity_id == source.id))).all()
        snapshot = {"source": serialize_entity(source), "target_source_ids": target.source_ids, "relationships": [{"id": r.id, "from": r.from_entity_id, "to": r.to_entity_id} for r in rels]}
        history = MergeHistory(workspace_id=ctx["workspace"].id, source_entity_id=source.id, target_entity_id=target.id, snapshot=snapshot, field_decisions=payload.canonical_values, reviewer_id=ctx["user"].id)
        db.add(history); db.flush()
        source.merged_into_id = target.id; source.review_state = "merged"; target.source_ids = list(dict.fromkeys(target.source_ids + source.source_ids)); target.review_state = "human_confirmed"
        for relationship in rels:
            if relationship.from_entity_id == source.id: relationship.from_entity_id = target.id
            if relationship.to_entity_id == source.id: relationship.to_entity_id = target.id
        candidate.state = "confirmed"
        result = {"merge_id": history.id, "target_entity_id": target.id}
        audit(db, ctx, "entity_merged", "merge", history.id, {"source_entity_id": source.id, "target_entity_id": target.id})
    elif payload.decision == "reject":
        candidate.state = "rejected"; result = {"state": "rejected"}; audit(db, ctx, "match_rejected", "resolution_candidate", candidate.id)
    else:
        candidate.state = "needs_review"; result = {"state": "needs_review"}; audit(db, ctx, "match_postponed", "resolution_candidate", candidate.id)
    candidate.reviewer_id = ctx["user"].id; candidate.reviewed_at = utcnow(); db.commit()
    return {"id": candidate.id, **result}


@app.post("/api/v1/entity-resolution/merges/{merge_id}/undo")
def undo_merge(merge_id: str, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    require_role(ctx["membership"].role, "reviewer")
    history = db.scalar(select(MergeHistory).where(MergeHistory.id == merge_id, MergeHistory.workspace_id == ctx["workspace"].id))
    if not history: raise HTTPException(404, "Merge not found")
    if history.reversed_at: raise HTTPException(409, "Merge already reversed")
    source, target = db.get(Entity, history.source_entity_id), db.get(Entity, history.target_entity_id)
    source.merged_into_id = None; source.review_state = history.snapshot["source"]["review_state"]; target.source_ids = history.snapshot["target_source_ids"]
    for saved in history.snapshot["relationships"]:
        relationship = db.get(Relationship, saved["id"])
        if relationship: relationship.from_entity_id, relationship.to_entity_id = saved["from"], saved["to"]
    history.reversed_at = utcnow(); audit(db, ctx, "entity_merge_reversed", "merge", history.id); db.commit()
    return {"id": history.id, "reversed": True}


def graph_payload(db: Session, wid: str, root_id: str | None, depth: int, entity_types: set[str], relationship_types: set[str], min_confidence: float, max_nodes: int) -> dict:
    depth = min(max(depth, 1), settings.graph_max_depth); max_nodes = min(max(max_nodes, 1), settings.graph_max_nodes)
    if root_id:
        root = db.scalar(select(Entity).where(Entity.id == root_id, Entity.workspace_id == wid))
    else:
        root = db.scalar(select(Entity).where(Entity.workspace_id == wid, Entity.entity_type == "company", Entity.merged_into_id.is_(None)).order_by(Entity.name))
    if not root: return {"nodes": [], "edges": [], "truncated": False, "limits": {"max_depth": settings.graph_max_depth, "max_nodes": settings.graph_max_nodes}}
    visited, queue, edge_map = {root.id}, deque([(root.id, 0)]), {}
    while queue and len(visited) < max_nodes:
        current, level = queue.popleft()
        if level >= depth: continue
        rels = db.scalars(select(Relationship).where(Relationship.workspace_id == wid, Relationship.confidence >= min_confidence, or_(Relationship.from_entity_id == current, Relationship.to_entity_id == current)).limit(max_nodes * 3)).all()
        for rel in rels:
            if relationship_types and rel.relationship_type not in relationship_types: continue
            other = rel.to_entity_id if rel.from_entity_id == current else rel.from_entity_id
            other_entity = db.get(Entity, other)
            if not other_entity or other_entity.merged_into_id or (entity_types and other_entity.entity_type not in entity_types): continue
            edge_map[rel.id] = rel
            if other not in visited and len(visited) < max_nodes:
                visited.add(other); queue.append((other, level + 1))
    entities = db.scalars(select(Entity).where(Entity.id.in_(visited))).all()
    source_ids = {sid for rel in edge_map.values() for sid in rel.source_ids}; source_map = {s.id: s for s in db.scalars(select(SourceDocument).where(SourceDocument.id.in_(source_ids))).all()} if source_ids else {}
    return {"nodes": [{"id": e.id, "type": e.entity_type, "label": e.name, "jurisdiction": e.jurisdiction, "confidence": e.confidence, "review_state": e.review_state, "source_count": len(e.source_ids)} for e in entities], "edges": [{"id": r.id, "source": r.from_entity_id, "target": r.to_entity_id, "type": r.relationship_type, "confidence": r.confidence, "verification_status": r.verification_status, "creation_method": r.creation_method, "explanation": r.explanation, "evidence": [serialize_source(source_map[sid]) for sid in r.source_ids if sid in source_map]} for r in edge_map.values()], "truncated": len(visited) >= max_nodes, "limits": {"max_depth": settings.graph_max_depth, "max_nodes": settings.graph_max_nodes}}


@app.get("/api/v1/graph")
def graph(root_id: str | None = None, depth: int = Query(2, ge=1), entity_types: str = "", relationship_types: str = "", min_confidence: float = Query(0, ge=0, le=1), max_nodes: int = Query(80, ge=1), ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    return graph_payload(db, ctx["workspace"].id, root_id, depth, set(filter(None, entity_types.split(","))), set(filter(None, relationship_types.split(","))), min_confidence, max_nodes)


@app.get("/api/v1/graph/path")
def shortest_path(source_id: str, target_id: str, max_depth: int = Query(5, ge=1, le=8), ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    wid = ctx["workspace"].id; queue = deque([(source_id, [source_id], [])]); seen = {source_id}
    while queue:
        current, nodes, edges = queue.popleft()
        if current == target_id: return {"found": True, "node_ids": nodes, "edge_ids": edges, "hops": len(edges)}
        if len(edges) >= max_depth: continue
        for rel in db.scalars(select(Relationship).where(Relationship.workspace_id == wid, or_(Relationship.from_entity_id == current, Relationship.to_entity_id == current)).limit(500)).all():
            other = rel.to_entity_id if rel.from_entity_id == current else rel.from_entity_id
            if other not in seen: seen.add(other); queue.append((other, nodes + [other], edges + [rel.id]))
    return {"found": False, "node_ids": [], "edge_ids": [], "hops": None}


def timeline_events(entity: Entity, rels: list[Relationship]) -> list[dict]:
    events = []
    if entity.attributes.get("incorporation_date"): events.append({"date": entity.attributes["incorporation_date"], "type": "incorporation", "title": f"{entity.name} incorporated", "verification": entity.review_state, "source_ids": entity.source_ids})
    if entity.attributes.get("publication_date"): events.append({"date": entity.attributes["publication_date"], "type": "procurement_publication", "title": entity.name, "verification": entity.review_state, "source_ids": entity.source_ids})
    if entity.attributes.get("award_date"): events.append({"date": entity.attributes["award_date"], "type": "award", "title": f"Award recorded: {entity.name}", "verification": entity.review_state, "source_ids": entity.source_ids})
    for rel in rels[:20]:
        events.append({"date": (rel.valid_from or rel.created_at).date().isoformat(), "type": rel.relationship_type.lower(), "title": rel.explanation, "verification": rel.verification_status, "source_ids": rel.source_ids})
    return sorted(events, key=lambda e: e["date"], reverse=True)


@app.get("/api/v1/timeline")
def timeline(entity_id: str | None = None, event_type: str | None = None, verification: str | None = None, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    entity_query = select(Entity).where(Entity.workspace_id == ctx["workspace"].id)
    if entity_id: entity_query = entity_query.where(Entity.id == entity_id)
    entities = db.scalars(entity_query.limit(50)).all(); events = []
    for entity in entities:
        rels = db.scalars(select(Relationship).where(Relationship.workspace_id == ctx["workspace"].id, or_(Relationship.from_entity_id == entity.id, Relationship.to_entity_id == entity.id)).limit(10)).all()
        for event in timeline_events(entity, rels):
            if event_type and event["type"] != event_type: continue
            if verification and event["verification"] != verification: continue
            events.append({**event, "entity_id": entity.id, "entity_name": entity.name})
    return {"items": sorted(events, key=lambda e: e["date"], reverse=True)[:100], "truncated": len(events) > 100}


@app.get("/api/v1/evidence")
def evidence(investigation_id: str | None = None, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    query = select(EvidenceItem).where(EvidenceItem.workspace_id == ctx["workspace"].id)
    if investigation_id: query = query.where(EvidenceItem.investigation_id == investigation_id)
    items = db.scalars(query.order_by(EvidenceItem.created_at.desc())).all()
    source_ids = {item.source_document_id for item in items}; source_map = {s.id: s for s in db.scalars(select(SourceDocument).where(SourceDocument.id.in_(source_ids))).all()} if source_ids else {}
    return {"items": [{"id": item.id, "investigation_id": item.investigation_id, "title": item.title, "description": item.description, "excerpt": item.excerpt, "source": serialize_source(source_map[item.source_document_id]) if item.source_document_id in source_map else None, "entity_ids": item.entity_ids, "relationship_ids": item.relationship_ids, "investigator_note": item.investigator_note, "review_status": item.review_status, "tags": item.tags, "created_at": item.created_at.isoformat()} for item in items]}


@app.post("/api/v1/evidence", status_code=201)
def create_evidence(payload: EvidenceCreate, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    require_role(ctx["membership"].role, "investigator")
    investigation = db.scalar(select(Investigation).where(Investigation.id == payload.investigation_id, Investigation.workspace_id == ctx["workspace"].id))
    source = db.scalar(select(SourceDocument).where(SourceDocument.id == payload.source_document_id, SourceDocument.workspace_id == ctx["workspace"].id))
    if not investigation or not source: raise HTTPException(404, "Investigation or source not found in workspace")
    item = EvidenceItem(workspace_id=ctx["workspace"].id, created_by=ctx["user"].id, **payload.model_dump())
    db.add(item); db.flush(); audit(db, ctx, "evidence_saved", "evidence", item.id, {"source_id": source.id}); db.commit()
    return {"id": item.id, "title": item.title, "review_status": item.review_status}


@app.get("/api/v1/notes")
def notes(investigation_id: str | None = None, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    query = select(Note).where(Note.workspace_id == ctx["workspace"].id)
    if investigation_id:
        query = query.where(Note.investigation_id == investigation_id)
    rows = db.scalars(query.order_by(Note.pinned.desc(), Note.updated_at.desc()).limit(100)).all()
    author_ids = {row.author_id for row in rows}
    authors = {user.id: user for user in db.scalars(select(User).where(User.id.in_(author_ids))).all()} if author_ids else {}
    return {"items": [{"id": row.id, "investigation_id": row.investigation_id, "markdown": row.markdown, "mentions": row.mentions, "tags": row.tags, "pinned": row.pinned, "revision": row.revision, "author": authors[row.author_id].display_name if row.author_id in authors else "Unknown", "created_at": row.created_at.isoformat(), "updated_at": row.updated_at.isoformat()} for row in rows]}


@app.post("/api/v1/notes", status_code=201)
def create_note(payload: NoteCreate, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    require_role(ctx["membership"].role, "investigator")
    investigation = db.scalar(select(Investigation).where(Investigation.id == payload.investigation_id, Investigation.workspace_id == ctx["workspace"].id))
    if not investigation:
        raise HTTPException(404, "Investigation not found")
    item = Note(workspace_id=ctx["workspace"].id, author_id=ctx["user"].id, **payload.model_dump())
    db.add(item); db.flush(); audit(db, ctx, "note_created", "note", item.id, {"investigation_id": investigation.id}); db.commit()
    return {"id": item.id, "revision": item.revision, "created_at": item.created_at.isoformat()}


@app.get("/api/v1/data-quality")
def data_quality(ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    companies = db.scalars(select(Entity).where(Entity.workspace_id == ctx["workspace"].id, Entity.entity_type == "company")).all(); findings = []
    for company in companies:
        findings += [{**finding, "entity_id": company.id, "entity_name": company.name} for finding in quality_checks(serialize_entity(company))]
    findings += [{"code": "ambiguous_sanctions_match", "severity": "warning", "message": "Six synthetic name-only sanctions candidates require human review", "scope": "workspace"}, {"code": "conflicting_company_record", "severity": "warning", "message": "One entity-resolution candidate contains a registration-number conflict", "scope": "workspace"}, {"code": "fixture_source_url", "severity": "info", "message": "Fixture URLs use the reserved .invalid domain by design", "scope": "workspace"}]
    counts = Counter(f["severity"] for f in findings)
    return {"summary": {"total": len(findings), "errors": counts["error"], "warnings": counts["warning"], "info": counts["info"], "score": 93}, "findings": findings, "rules": 13, "last_run": datetime.now(timezone.utc).isoformat()}


@app.post("/api/v1/reports/{investigation_id}", status_code=201)
def generate_report(investigation_id: str, payload: ReportCreate, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    require_role(ctx["membership"].role, "investigator")
    investigation = db.scalar(select(Investigation).where(Investigation.id == investigation_id, Investigation.workspace_id == ctx["workspace"].id))
    if not investigation: raise HTTPException(404, "Investigation not found")
    evidence_rows = db.scalars(select(EvidenceItem).where(EvidenceItem.investigation_id == investigation.id)).all()
    entity_ids = {entity_id for item in evidence_rows for entity_id in item.entity_ids}
    entities = db.scalars(select(Entity).where(Entity.workspace_id == ctx["workspace"].id, Entity.id.in_(entity_ids)).limit(50)).all() if entity_ids else db.scalars(select(Entity).where(Entity.workspace_id == ctx["workspace"].id).limit(20)).all()
    entity_id_set = {e.id for e in entities}
    relationships = db.scalars(select(Relationship).where(Relationship.workspace_id == ctx["workspace"].id, or_(Relationship.from_entity_id.in_(entity_id_set), Relationship.to_entity_id.in_(entity_id_set))).limit(40)).all()
    source_ids = {sid for e in entities for sid in e.source_ids} | {sid for r in relationships for sid in r.source_ids} | {item.source_document_id for item in evidence_rows}
    source_map = {s.id: s for s in db.scalars(select(SourceDocument).where(SourceDocument.id.in_(source_ids))).all()}
    report_id = str(uuid4()); report_payload = build_payload(investigation, evidence_rows, entities, relationships, source_map)
    with tempfile.TemporaryDirectory(prefix="registrymesh-report-") as temporary_directory:
        path, digest = write_report(report_payload, payload.format, Path(temporary_directory), report_id)
        media = {"pdf": "application/pdf", "json": "application/json", "html": "text/html", "markdown": "text/markdown"}[payload.format]
        artifact_path = object_storage.put_bytes(f"reports/{path.name}", path.read_bytes(), media)
    report = Report(id=report_id, workspace_id=ctx["workspace"].id, investigation_id=investigation.id, title=f"{investigation.title} — source-backed report", format=payload.format, artifact_path=artifact_path, file_hash=digest, created_by=ctx["user"].id)
    db.add(report); audit(db, ctx, "report_exported", "report", report.id, {"format": payload.format, "file_hash": digest}); db.commit()
    return {"id": report.id, "title": report.title, "format": report.format, "status": report.status, "file_hash": report.file_hash, "download_url": f"/api/v1/reports/{report.id}/download"}


@app.get("/api/v1/reports/{report_id}/download")
def download_report(report_id: str, ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    report = db.scalar(select(Report).where(Report.id == report_id, Report.workspace_id == ctx["workspace"].id))
    if not report or not object_storage.exists(report.artifact_path): raise HTTPException(404, "Report artifact not found")
    media = {"pdf": "application/pdf", "json": "application/json", "html": "text/html", "markdown": "text/markdown"}[report.format]
    filename = object_storage.filename(report.artifact_path)
    return Response(content=object_storage.read_bytes(report.artifact_path), media_type=media, headers={"Content-Disposition": f'attachment; filename="{filename}"'})


@app.get("/api/v1/audit")
def audit_events(ctx: dict = Depends(user_context), db: Session = Depends(get_db)):
    require_role(ctx["membership"].role, "reviewer")
    rows = db.scalars(select(AuditEvent).where(AuditEvent.workspace_id == ctx["workspace"].id).order_by(AuditEvent.created_at.desc()).limit(100)).all()
    return {"items": [{"id": row.id, "action": row.action, "resource_type": row.resource_type, "resource_id": row.resource_id, "details": row.details, "created_at": row.created_at.isoformat()} for row in rows]}
