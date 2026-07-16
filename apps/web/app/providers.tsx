"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createContext, useContext, useMemo, useState } from "react";

const messages = {
  en: { dashboard: "Dashboard", investigations: "Investigations", search: "Global search", graph: "Graph explorer", resolution: "Entity resolution", imports: "Imports", timeline: "Timeline", evidence: "Evidence library", quality: "Data quality", settings: "Settings", disclaimer: "RegistryMesh EU surfaces public-record connections and automated suggestions for human review. It does not determine wrongdoing." },
  ro: { dashboard: "Panou", investigations: "Investigații", search: "Căutare globală", graph: "Explorator graf", resolution: "Rezoluția entităților", imports: "Importuri", timeline: "Cronologie", evidence: "Bibliotecă de dovezi", quality: "Calitatea datelor", settings: "Setări", disclaimer: "RegistryMesh EU evidențiază conexiuni din registre publice și sugestii automate pentru verificare umană. Nu stabilește existența unor fapte ilegale." },
} as const;
type Locale = keyof typeof messages;
type MessageKey = keyof typeof messages.en;
const I18nContext = createContext({ locale: "en" as Locale, setLocale: (() => undefined) as (locale: Locale) => void, t: (key: MessageKey) => messages.en[key] as string });
export const useI18n = () => useContext(I18nContext);

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 15_000, retry: 1, refetchOnWindowFocus: false } } }));
  const [locale, setLocale] = useState<Locale>("en");
  const value = useMemo(() => ({ locale, setLocale, t: (key: MessageKey) => messages[locale][key] as string }), [locale]);
  return <QueryClientProvider client={client}><I18nContext.Provider value={value}>{children}</I18nContext.Provider></QueryClientProvider>;
}
