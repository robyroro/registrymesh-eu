const rank = { viewer: 0, reviewer: 1, investigator: 2, administrator: 3, owner: 4 } as const;
export type Role = keyof typeof rank;
export function can(role: Role, action: "view" | "review" | "write" | "admin") {
  const required = { view: 0, review: 1, write: 2, admin: 3 }[action];
  return rank[role] >= required;
}
