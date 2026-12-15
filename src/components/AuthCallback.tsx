import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router"
import { formatAuthError, supabase } from "../lib/supabase"
import { finishSignIn } from "../app/session"
import { BrandMark } from "./BrandLogo"
import { Notice } from "./ui"

let oauthCompletionTask: Promise<string> | null = null

function completeOAuthAndRoute() {
  if (!oauthCompletionTask) {
    oauthCompletionTask = (async () => {
      await supabase.auth.completeOAuthCallback()
      return finishSignIn()
    })()
    void oauthCompletionTask.catch(() => { oauthCompletionTask = null })
  }
  return oauthCompletionTask
}

export default function AuthCallback() {
  const navigate = useNavigate()
  const [error, setError] = useState("")
  const [working, setWorking] = useState(true)

  useEffect(() => {
    let active = true
    async function complete() {
      try {
        const destination = await completeOAuthAndRoute()
        if (active) navigate(destination, { replace: true })
      } catch (cause) {
        if (active) setError(formatAuthError(cause, "Google sign-in could not be completed."))
      } finally {
        if (active) setWorking(false)
      }
    }
    void complete()
    return () => { active = false }
  }, [navigate])

  return (
    <main className="login-page">
      <section className="login-form-wrap">
        <div className="login-form">
          <div className="mobile-brand"><BrandMark size={30} />DentCare</div>
          <h2>{working ? "Completing Google sign-in" : "Sign-in needs attention"}</h2>
          {working ? (
            <p>Verifying your account and preparing your patient workspace…</p>
          ) : (
            <>
              <Notice tone="danger">{error}</Notice>
              <p>Please return to DentCare and try signing in again.</p>
              <Link to="/login" className="btn btn-primary">Back to sign in</Link>
            </>
          )}
        </div>
      </section>
    </main>
  )
}
