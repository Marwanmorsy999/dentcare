import React from "react"
import ReactDOM from "react-dom/client"
import App from "./App"
import "./index.css"
import "./styles/odontogram.scoped.css"
import { refreshPatients } from "./app/patients"
import { refreshAppointments } from "./app/appointments"

await refreshPatients()
await refreshAppointments()

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
