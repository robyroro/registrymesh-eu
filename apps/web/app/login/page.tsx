"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ArrowRight, Eye, EyeOff, Fingerprint, LockKeyhole, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useRouter } from "next/navigation";
import { z } from "zod";
import { api } from "@/lib/api";

const schema = z.object({ email: z.string().email(), password: z.string().min(8) });
type FormData = z.infer<typeof schema>;

export default function LoginPage() {
  const router = useRouter();
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState("");
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<FormData>({ resolver: zodResolver(schema), defaultValues: { email: "demo@registrymesh.local", password: "DemoAccess!2026" } });
  const submit = async (values: FormData) => {
    setError("");
    try { await api("/api/v1/auth/login", { method: "POST", body: JSON.stringify(values) }); router.replace("/dashboard"); router.refresh(); }
    catch (exception) { setError(exception instanceof Error ? exception.message : "Login failed"); }
  };
  return <main className="login-shell">
    <section className="login-story" aria-label="RegistryMesh EU product introduction">
      <div className="brand brand-large"><span className="brand-mark"><Fingerprint /></span><span>RegistryMesh <b>EU</b></span></div>
      <div className="login-copy"><p className="eyebrow">PROVENANCE-FIRST RESEARCH</p><h1>Follow the record.<br /><span>Verify the connection.</span></h1><p>Research lawful public-business records across Europe with transparent matching, source-backed graphs, and reproducible reports.</p></div>
      <div className="trust-list"><div><ShieldCheck /><span><b>Human-reviewable</b><small>No automated accusations</small></span></div><div><LockKeyhole /><span><b>Local-first</b><small>Your research stays in your workspace</small></span></div></div>
      <p className="login-disclaimer">Demo content is entirely synthetic. RegistryMesh EU does not determine wrongdoing.</p>
    </section>
    <section className="login-panel">
      <form className="login-card" onSubmit={handleSubmit(submit)}>
        <div><p className="eyebrow">DEMO WORKSPACE</p><h2>Welcome back</h2><p>Sign in to continue your research.</p></div>
        <label>Email address<input aria-label="Email address" autoComplete="email" {...register("email")} />{errors.email && <small role="alert">Enter a valid email.</small>}</label>
        <label>Password<div className="password-field"><input aria-label="Password" type={visible ? "text" : "password"} autoComplete="current-password" {...register("password")} /><button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => setVisible(!visible)}>{visible ? <EyeOff /> : <Eye />}</button></div>{errors.password && <small role="alert">Password must be at least 8 characters.</small>}</label>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <button className="primary-button login-button" disabled={isSubmitting}>{isSubmitting ? "Signing in…" : "Sign in"}<ArrowRight /></button>
        <div className="demo-hint"><b>Seeded demo account</b><span>demo@registrymesh.local</span><span>Password is pre-filled for local demonstration only.</span></div>
      </form>
    </section>
  </main>;
}
