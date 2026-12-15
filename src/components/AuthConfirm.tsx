import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router"
import { finishSignIn } from "../app/session"
import { formatAuthError, supabase } from "../lib/supabase"
import { BrandMark } from "./BrandLogo"
import { Notice } from "./ui"

let emailConfirmationTask: Promise<string> | null = null

function confirmAndRoute(tokenHash: string) {
  if (!emailConfirmationTask) {
    emailConfirmationTask = (async () => {
      await supabase.auth.verifyEmailToken(tokenHash)
      return finishSignIn()
    })()
    void emailConfirmationTask.catch(() => { emailConfirmationTask = null })
  }
  return emailConfirmationTask
}

export default function AuthConfirm() {
  const navigate = useNavigate()
  const [error, setError] = useState("")
  const [working, setWorking] = useState(true)

  useEffect(() => {
    let active = true

    async function confirm() {
      try {
        const params = new URLSearchParams(window.location.search)
        const tokenHash = params.get("token_hash") ?? ""
        const type = params.get("type")
        const callbackError = params.get("error_description") || params.get("error")
        if (callbackError) throw new Error(callbackError.replace(/\+/g, " "))
        if (type !== "email" || !tokenHash) {
          throw new Error("This confirmation link is incomplete or has expired. Request a new confirmation email.")
        }

        const destination = await confirmAndRoute(tokenHash)
        if (active) navigate(destination, { replace: true })
      } catch (cause) {
        if (active) setError(formatAuthError(cause, "Your email address could not be confirmed."))
      } finally {
        if (active) setWorking(false)
      }
    }

    void confirm()
    return () => { active = false }
  }, [navigate])

  return (
    <main className="login-page">
      <section className="login-form-wrap">
        <div className="login-form">
          <div className="mobile-brand"><BrandMark size={30} />DentCare</div>
          <h2>{working ? "Confirming your email" : "Email confirmation needs attention"}</h2>
          {working ? (
            <p>Verifying your email address and activating your patient account…</p>
          ) : (
            <>
              {error ? <Notice tone="danger">{error}</Notice> : <Notice tone="success">Your email is confirmed.</Notice>}
              <p>Return to DentCare to continue.</p>
              <Link to="/login" className="btn btn-primary">Continue to sign in</Link>
            </>
          )}
        </div>
      </section>
    </main>
  )
}
