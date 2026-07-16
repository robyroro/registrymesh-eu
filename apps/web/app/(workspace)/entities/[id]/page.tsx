import { EntityView } from "@/components/entity-view";
export default async function Page({params}:{params:Promise<{id:string}>}){return <EntityView id={(await params).id}/>}
