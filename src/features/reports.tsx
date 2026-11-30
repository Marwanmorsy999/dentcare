import { useMemo } from "react"
import { 
  Users, 
  CalendarDays, 
  TrendingUp, 
  CircleDollarSign,
  ArrowUpRight,
  ArrowDownRight
} from "lucide-react"
import { Card, PageTitle, Badge } from "../components/ui"
import { useBilling } from "../app/billing"
import { patients } from "../app/patients"
import { useAppointments } from "../app/appointments"
import { money } from "../app/practice"

export function ReportsPage() {
  const { payments } = useBilling()
  const appointments = useAppointments()
  
  const stats = useMemo(() => {
    const totalRevenue = payments.reduce((sum, p) => sum + p.amount, 0)
    const thisMonth = new Date().toISOString().slice(0, 7)
    const revenueThisMonth = payments
      .filter(p => p.recordedAt.startsWith(thisMonth))
      .reduce((sum, p) => sum + p.amount, 0)
    
    const newPatientsThisMonth = patients.filter(p => {
       // Using registeredOn or created_at if available. 
       // For demo, we'll just mock some logic or look at registeredOn.
       return p.registeredOn.includes("2026") // Simple filter for current year demo
    }).length

    const completedAppts = appointments.filter(a => a.status === "Completed").length
    const cancelledAppts = appointments.filter(a => a.status === "Cancelled").length

    return {
      totalRevenue,
      revenueThisMonth,
      newPatientsThisMonth,
      completedAppts,
      cancelledAppts,
      collectionByMethod: payments.reduce((acc, p) => {
        acc[p.method] = (acc[p.method] || 0) + p.amount
        return acc
      }, {} as Record<string, number>)
    }
  }, [payments, appointments])

  return (
    <>
      <PageTitle 
        title="Practice Reports" 
        subtitle="Financial and operational performance overview" 
      />
      
      <div className="stats-grid">
        <Card className="stat">
          <span className="stat-icon green">
            <CircleDollarSign size={21} />
          </span>
          <div>
            <strong>{money(stats.totalRevenue)}</strong>
            <span>Total Revenue</span>
            <small className="green-text">
              <ArrowUpRight size={12} /> Cumulative collections
            </small>
          </div>
        </Card>

        <Card className="stat">
          <span className="stat-icon blue">
            <TrendingUp size={21} />
          </span>
          <div>
            <strong>{money(stats.revenueThisMonth)}</strong>
            <span>Revenue (This Month)</span>
            <small>Current billing cycle</small>
          </div>
        </Card>

        <Card className="stat">
          <span className="stat-icon purple">
            <Users size={21} />
          </span>
          <div>
            <strong>{stats.newPatientsThisMonth}</strong>
            <span>New Patients</span>
            <small>Registered this year</small>
          </div>
        </Card>

        <Card className="stat">
          <span className="stat-icon amber">
            <CalendarDays size={21} />
          </span>
          <div>
            <strong>{stats.completedAppts}</strong>
            <span>Completed Visits</span>
            <small>{stats.cancelledAppts} cancellations</small>
          </div>
        </Card>
      </div>

      <div className="dashboard-grid">
        <Card className="span-2">
          <div className="section-head">
            <h2>Collections by Method</h2>
          </div>
          <div className="collection-list" style={{ padding: "16px 0" }}>
            {Object.entries(stats.collectionByMethod).length === 0 ? (
               <p className="body-copy" style={{ padding: "0 16px" }}>No payments recorded yet.</p>
            ) : (
              Object.entries(stats.collectionByMethod).map(([method, amount]) => (
                <div key={method} className="follow" style={{ borderBottom: "1px solid var(--line)", padding: "12px 16px" }}>
                  <b>{method}</b>
                  <span style={{ flex: 1, textAlign: "right" }}>{money(amount)}</span>
                  <div style={{ marginLeft: 16, width: 100, height: 8, background: "var(--line)", borderRadius: 4, overflow: "hidden" }}>
                    <div style={{ 
                      width: `${(amount / stats.totalRevenue) * 100}%`, 
                      height: "100%", 
                      background: "var(--blue)" 
                    }} />
                  </div>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card>
          <div className="section-head">
            <h2>Recent Activity</h2>
          </div>
          <div className="audit-list">
            {payments.slice(0, 5).map(p => (
              <article key={p.id}>
                <div className="audit-icon">
                  <CircleDollarSign size={17} />
                </div>
                <div>
                  <strong>{money(p.amount)} received</strong>
                  <span>{p.method} · {p.patientSlug}</span>
                  <small>{p.recordedAt.slice(0, 10)}</small>
                </div>
              </article>
            ))}
            {payments.length === 0 && <p className="body-copy">No recent payments.</p>}
          </div>
        </Card>
      </div>
    </>
  )
}
