import "../styles/site.css"
import { useEffect, useRef, useState } from "react"
import { MessageSquare, Phone, Send, X } from "lucide-react"

const FAQS: { q: string; a: string }[] = [
  {
    q: "Can patients review their treatment plan?",
    a: "Yes. The patient portal opens their own appointments, treatment plans, notes, imaging and profile in one focused view, and they can request a visit or ask about their own care.",
  },
  {
    q: "Where do clinicians find notes and imaging?",
    a: "Directly on the patient record, next to the visit they belong to.",
  },
  {
    q: "Who handles lab and radiology bookings?",
    a: "Fohoos. Patients discover and book providers there. DentCare keeps the care plan; nothing is synced or transferred.",
  },
  {
    q: "Does the Assistant give dental advice?",
    a: "This website chat answers product and workflow questions only. Inside the workspace, the clinic AI Assistant answers from clinic data by role and can complete tasks you ask for; clinical decisions stay with the dentist.",
  },
]

type ChatMessage = { role: "bot" | "user"; text: string }

function matchAnswer(input: string): string {
  const lower = input.toLowerCase()
  if (lower.includes("plan") || lower.includes("patient")) {
    return FAQS[0].a
  }
  if (lower.includes("note") || lower.includes("imaging") || lower.includes("image")) {
    return FAQS[1].a
  }
  if (lower.includes("lab") || lower.includes("radio") || lower.includes("fohoos") || lower.includes("book")) {
    return FAQS[2].a
  }
  if (lower.includes("advice") || lower.includes("diagnos") || lower.includes("clinical")) {
    return FAQS[3].a
  }
  if (lower.includes("hello") || lower.includes("hi") || lower.includes("help")) {
    return "Hi — I can help with product and workflow questions (appointments, records, patient portal, Fohoos). This chat does not give clinical advice."
  }
  return "I only cover DentCare product and workflow topics. Try asking about treatment plans, notes & imaging, Fohoos bookings, or whether I give clinical advice."
}

export default function FloatingWidgets() {
  const [chatOpen, setChatOpen] = useState(false)
  const [input, setInput] = useState("")
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: "bot",
      text: "Hi — I’m the DentCare Assistant. Ask about the workspace, patient portal, or Fohoos. This chat does not give clinical advice.",
    },
  ])
  const listRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [messages, chatOpen])

  function send() {
    const text = input.trim()
    if (!text) return
    setMessages((m) => [
      ...m,
      { role: "user", text },
      { role: "bot", text: matchAnswer(text) },
    ])
    setInput("")
  }

  function askFaq(q: string) {
    setMessages((m) => [
      ...m,
      { role: "user", text: q },
      { role: "bot", text: matchAnswer(q) },
    ])
  }

  // Set VITE_WHATSAPP_NUMBER (digits with country code, e.g. 201001234567).
  // Without it the WhatsApp button is hidden instead of linking to a dead number.
  const whatsappNumber = String(import.meta.env.VITE_WHATSAPP_NUMBER ?? "").replace(/\D/g, "")
  const whatsappHref = whatsappNumber
    ? `https://wa.me/${whatsappNumber}?text=` +
      encodeURIComponent("Hi — I’d like to learn more about DentCare.")
    : null

  return (
    <div className="dc-float" aria-live="polite">
      {chatOpen && (
        <div
          className="dc-float-chat"
          role="dialog"
          aria-label="DentCare Assistant"
        >
          <div className="dc-float-chat-head">
            <span className="dc-float-chat-brand">
              <MessageSquare size={16} /> DentCare Assistant
            </span>
            <button
              type="button"
              className="dc-float-chat-close"
              onClick={() => setChatOpen(false)}
              aria-label="Close assistant"
            >
              <X size={18} />
            </button>
          </div>
          <div className="dc-float-chat-body" ref={listRef}>
            {messages.map((msg, i) => (
              <div
                key={i}
                className={
                  msg.role === "bot" ? "dc-float-msg bot" : "dc-float-msg user"
                }
              >
                {msg.text}
              </div>
            ))}
            <div className="dc-float-suggestions">
              {FAQS.slice(0, 3).map((f) => (
                <button key={f.q} type="button" onClick={() => askFaq(f.q)}>
                  {f.q}
                </button>
              ))}
            </div>
          </div>
          <form
            className="dc-float-chat-foot"
            onSubmit={(e) => {
              e.preventDefault()
              send()
            }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask a product question…"
              aria-label="Message"
            />
            <button type="submit" aria-label="Send">
              <Send size={16} />
            </button>
          </form>
        </div>
      )}

      <div className="dc-float-stack">
        <button
          type="button"
          className={`dc-float-btn dc-float-ai${chatOpen ? " is-open" : ""}`}
          onClick={() => setChatOpen((o) => !o)}
          aria-label={chatOpen ? "Close assistant" : "Open DentCare Assistant"}
          title="DentCare Assistant"
        >
          {chatOpen ? <X size={20} /> : <MessageSquare size={20} />}
        </button>
        {whatsappHref && (
          <a
            className="dc-float-btn dc-float-wa"
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Chat on WhatsApp"
            title="WhatsApp"
          >
            <Phone size={20} />
          </a>
        )}
      </div>
    </div>
  )
}
