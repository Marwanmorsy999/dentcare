import React from "react"
import ReactDOM from "react-dom/client"
import App from "./App"
import "./index.css"
import "./styles/odontogram.scoped.css"

const root = document.getElementById("root")
if (!root) throw new Error("DentCare root element was not found.")

ReactDOM.createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
