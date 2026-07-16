"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity, ArrowRight, BookOpenCheck, Building2, CircleAlert, Database, FileCheck2, GitCompareArrows, Network, Plus, Upload } from "lucide-react";
import Link from "next/link";
import { api } from "@/lib/api";
import { Badge, Card, CardHeader, ErrorState, Loading, PageHeader, ProvenanceNotice } from "./ui";

type Dashboard = { counts: Record<string, number>; source_coverage: number; verified_relationships: number; entity_types: {type:string;count:number}[]; investigations: {id:string;title:string;description:string;status:string;tags:string[];updated_at:string}[]; imports:{id:string;connector:string;status:string;records:number;warnings:number;ended_at:string}[]; activity:{label:string;time:string;tone:string}[] };

export function DashboardView() {
  const query = useQuery({ queryKey: ["dashboard"], queryFn: () => api<Dashboard>("/api/v1/dashboard") });
  if (query.isLoading) return <Loading />;
  if (!query.data) return <ErrorState message={query.error instanceof Error ? query.error.message : undefined} />;
  const data = query.data;
  const kpis = [
    {label:"Entities",value:data.counts.entities,detail:"across 9 record types",icon:Building2,tone:"blue"},
    {label:"Relationships",value:data.counts.relationships,detail:`${data.verified_relationships}% source-verified`,icon:Network,tone:"cyan"},
    {label:"Source records",value:data.counts.sources,detail:`${data.source_coverage}% field coverage`,icon:Database,tone:"green"},
    {label:"Review queue",value:data.counts.unresolved_matches,detail:"human decision required",icon:GitCompareArrows,tone:"amber"},
  ];
  return <div data-page="dashboard">
    <PageHeader eyebrow="RESEARCH OVERVIEW" title="Good morning, Alex." description="Your synthetic demo workspace is source-backed, current, and ready for review." actions={<><Link className="secondary-button" href="/imports"><Upload />Import records</Link><Link className="primary-button" href="/investigations?create=1"><Plus />New investigation</Link></>} />
    <ProvenanceNotice />
    <section className="kpi-grid" aria-label="Workspace metrics">{kpis.map(({label,value,detail,icon:Icon,tone})=><Card className="kpi-card" key={label}><div className={`kpi-icon kpi-${tone}`}><Icon /></div><div><span>{label}</span><b>{value.toLocaleString()}</b><small>{detail}</small></div><Activity className="kpi-spark" /></Card>)}</section>
    <div className="dashboard-grid">
      <Card className="investigation-card"><CardHeader title="Active investigations" subtitle="Research spaces with recent activity" action={<Link href="/investigations" className="text-link">View all <ArrowRight /></Link>} /><div className="investigation-list">{data.investigations.map((item,index)=><Link href={`/investigations/${item.id}`} className="investigation-row" key={item.id}><span className={`investigation-symbol symbol-${index}`}><BookOpenCheck /></span><span className="investigation-copy"><b>{item.title}</b><small>{item.description}</small><span>{item.tags.map(tag=><em key={tag}>{tag}</em>)}</span></span><span className="investigation-meta"><Badge tone={item.status === "active" ? "green" : item.status.includes("review") ? "amber" : "neutral"}>{item.status.replaceAll("_"," ")}</Badge><small>Updated {new Date(item.updated_at).toLocaleDateString()}</small></span><ArrowRight /></Link>)}</div></Card>
      <Card><CardHeader title="Entity distribution" subtitle="Normalized records by public-business type" action={<Badge tone="blue">live index</Badge>} /><div className="distribution-chart">{data.entity_types.sort((a,b)=>b.count-a.count).slice(0,7).map((item,index)=><div key={item.type}><span><i className={`dot dot-${index}`} />{item.type}</span><div><i style={{width:`${Math.max(7,item.count/Math.max(...data.entity_types.map(v=>v.count))*100)}%`}} /></div><b>{item.count}</b></div>)}</div><div className="chart-footer"><span><FileCheck2 />Fields with at least one source</span><b>{data.source_coverage}%</b></div></Card>
      <Card><CardHeader title="Recent imports" subtitle="Preserved raw records and transformations" action={<Link href="/imports" className="text-link">Manage <ArrowRight /></Link>} /><div className="compact-list">{data.imports.map(run=><div key={run.id}><span className="record-icon"><Upload /></span><span><b>{run.connector.replaceAll("-"," ")}</b><small>{run.records} records · {run.warnings} warnings</small></span><Badge tone={run.warnings ? "amber" : "green"}>{run.status}</Badge></div>)}</div></Card>
      <Card><CardHeader title="Attention needed" subtitle="Human review and data-quality signals" /><div className="attention-list"><Link href="/resolution"><span className="attention-icon amber"><GitCompareArrows /></span><span><b>{data.counts.unresolved_matches} resolution candidates</b><small>Compare signals and conflicting identifiers</small></span><ArrowRight /></Link><Link href="/quality"><span className="attention-icon red"><CircleAlert /></span><span><b>{data.counts.quality_warnings} data-quality warnings</b><small>One conflict is high priority</small></span><ArrowRight /></Link><Link href="/evidence"><span className="attention-icon blue"><FileCheck2 /></span><span><b>2 new evidence items</b><small>Source excerpts ready for review</small></span><ArrowRight /></Link></div></Card>
    </div>
  </div>;
}
