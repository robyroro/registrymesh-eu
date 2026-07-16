import type { ButtonHTMLAttributes, PropsWithChildren } from "react";
export function Badge({children,tone="neutral"}:PropsWithChildren<{tone?:"neutral"|"blue"|"amber"|"green"|"red"}>){return <span data-tone={tone} className={`rm-badge rm-badge-${tone}`}>{children}</span>}
export function Button({children,className="",...props}:ButtonHTMLAttributes<HTMLButtonElement>){return <button className={`rm-button ${className}`} {...props}>{children}</button>}
