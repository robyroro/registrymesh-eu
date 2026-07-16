import { InvestigationOverview } from "@/components/investigations-view";
export default async function Page({params}:{params:Promise<{id:string}>}){return <InvestigationOverview id={(await params).id}/>}
