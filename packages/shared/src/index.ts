export type EntityType = "company" | "person" | "address" | "procurement" | "grant" | "trademark" | "sanction" | "source" | "authority";
export type VerificationState = "verified" | "human_confirmed" | "unverified_inference" | "suggested";
export interface ProvenanceRef { sourceId: string; title: string; accessedAt: string; hash: string }
export interface EntitySummary { id: string; type: EntityType; name: string; jurisdiction: string; confidence: number; identifiers: Record<string,string>; sourceCount: number }
