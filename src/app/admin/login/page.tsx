"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LoaderCircle, LockKeyhole } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setErrorMessage("");
    try {
      const supabase = createSupabaseBrowserClient();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw new Error(error.message);
      if (data.user.app_metadata.role !== "admin") {
        await supabase.auth.signOut();
        throw new Error("This account does not have studio administrator access.");
      }
      router.replace("/admin");
      router.refresh();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Sign-in failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="admin-login-page">
      <Link href="/" className="admin-back-link"><ArrowLeft size={15} /> Back to the studio</Link>
      <section className="admin-login-card">
        <span className="admin-login-mark">K</span>
        <p className="eyebrow"><span /> STUDIO ACCESS</p>
        <h1>Welcome <em>back.</em></h1>
        <p className="admin-login-copy">Sign in to manage appointments, services and the studio gallery.</p>
        <form onSubmit={signIn}>
          <label className="field">
            <span>Email address</span>
            <input autoComplete="username" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
          </label>
          <label className="field">
            <span>Password</span>
            <input autoComplete="current-password" type="password" required value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {errorMessage && <p className="form-error" role="alert">{errorMessage}</p>}
          <button className="button button-gold" disabled={loading} type="submit">
            {loading ? <><LoaderCircle className="spin" size={15} /> Signing in</> : <><LockKeyhole size={15} /> Sign in securely</>}
          </button>
        </form>
        <p className="admin-login-footnote">Administrator accounts are provisioned by the studio owner.</p>
      </section>
    </main>
  );
}
