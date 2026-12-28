/** App-style alert after a session is booked, with the distance from this device to the clinic. */
import { getPractice } from "./practice"

export type Point = { lat: number; lng: number }

/** Reads "30.0444, 31.2357" (as copied from Google Maps). */
export function parsePoint(text: string | undefined): Point | null {
  const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(text ?? "")
  if (!m) return null
  const point = { lat: Number(m[1]), lng: Number(m[2]) }
  return Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 ? point : null
}

/** Straight-line distance in kilometres. */
export function distanceKm(a: Point, b: Point) {
  const rad = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 12742 * Math.asin(Math.min(1, Math.sqrt(h)))
}

/** Road distance and time from the public OSRM router (no live traffic). Null if it cannot be reached. */
export async function drivingRoute(from: Point, to: Point): Promise<{ km: number; minutes: number } | null> {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=false`
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) })
    const route = (await res.json())?.routes?.[0]
    return route ? { km: route.distance / 1000, minutes: Math.round(route.duration / 60) } : null
  } catch {
    return null
  }
}

export function currentPosition(): Promise<Point | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null)
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
      () => resolve(null),
      { timeout: 10000, maximumAge: 60000 },
    )
  })
}

/** Must be called from the click that books, or phones will not ask. */
export function askToNotify() {
  try {
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission()
  } catch {
    /* the in-app banner still shows */
  }
}

function banner(text: string) {
  const el = document.createElement("div")
  el.className = "session-toast"
  el.setAttribute("role", "status")
  el.textContent = text
  el.onclick = () => el.remove()
  document.body.appendChild(el)
  setTimeout(() => el.remove(), 9000)
}

export async function notifySession(session: { patientName?: string; date: string; time: string }) {
  try {
    const clinic = parsePoint(getPractice().location)
    const here = clinic ? await currentPosition() : null
    const road = clinic && here ? await drivingRoute(here, clinic) : null
    const distance = !clinic
      ? "Clinic location is not set yet."
      : road
        ? `Drive to the clinic: ${road.km.toFixed(1)} km, about ${road.minutes} min.`
      : here
        ? `You are ${distanceKm(here, clinic).toFixed(1)} km from the clinic (straight line).`
        : "Allow location to see your distance."
    const title = "Session booked"
    const body = `${session.patientName ?? "Patient"} · ${session.date} at ${session.time}. ${distance}`
    banner(`${title}: ${body}`)
    if ("Notification" in window && Notification.permission === "granted") {
      const worker = await navigator.serviceWorker?.getRegistration()
      if (worker) await worker.showNotification(title, { body, icon: "/favicon.svg" })
      else new Notification(title, { body, icon: "/favicon.svg" })
    }
  } catch {
    /* a failed alert must never undo a saved booking */
  }
}
