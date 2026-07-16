import { SourceView } from "@/components/entity-view";
export default async function Page({params}:{params:Promise<{id:string}>}){return <SourceView id={(await params).id}/>}
