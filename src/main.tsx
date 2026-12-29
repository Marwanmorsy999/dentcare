import React from "react"
import ReactDOM from "react-dom/client"
import App from "./App"
import { isSupabaseConfigured } from "./lib/supabase"
import "./index.css"
import "./styles/odontogram.scoped.css"

// An emailed reset or invite link that lands anywhere else still belongs on the password page.
if (/(type=(recovery|invite)|error_code=otp_expired)/.test(window.location.hash) && window.location.pathname !== "/reset-password") {
  window.history.replaceState(null, "", `/reset-password${window.location.hash}`)
}

const root = document.getElementById("root")
if (!root) throw new Error("DentCare root element was not found.")

/** There is no offline or demo mode: without its database the app refuses to start. */
function SetupRequired() {
  return (
    <main style={{ maxWidth: 560, margin: "15vh auto", padding: 24, fontFamily: "system-ui, sans-serif", lineHeight: 1.5 }}>
      <h1 style={{ fontSize: 22 }}>DentCare is not connected to its database</h1>
      <p>
        This deployment is missing its Supabase settings, so nothing can be shown or saved. An administrator needs to set
        <code> VITE_SUPABASE_URL </code> and <code> VITE_SUPABASE_ANON_KEY </code> in the hosting environment and redeploy.
      </p>
    </main>
  )
}

ReactDOM.createRoot(root).render(<React.StrictMode>{isSupabaseConfigured ? <App /> : <SetupRequired />}</React.StrictMode>)

if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => undefined)
