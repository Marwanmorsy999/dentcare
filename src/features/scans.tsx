import { useEffect, useRef, useState } from "react"
import * as THREE from "three"
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js"
import { STLLoader } from "three/examples/jsm/loaders/STLLoader.js"
import { PLYLoader } from "three/examples/jsm/loaders/PLYLoader.js"
import { storage, supabase } from "../lib/supabase"

const BUCKET = "dental-scans"

/** Upload and rotate 3D mouth scans (STL or PLY) for one patient. */
export function Scans({ patient }: { patient: string }) {
  const [files, setFiles] = useState<string[]>([])
  const [open, setOpen] = useState("")
  const [message, setMessage] = useState("")
  const holder = useRef<HTMLDivElement>(null)

  async function refresh() {
    const { data, error } = await supabase.from("patient_scans").select("*").eq("patient_slug", patient)
    if (error) setMessage("Scans could not be loaded.")
    setFiles(((data ?? []) as { name: string }[]).map((f) => f.name))
  }
  useEffect(() => { setOpen(""); setMessage(""); setFiles([]); if (patient) void refresh() }, [patient])

  async function upload(file: File | undefined) {
    if (!file) return
    if (!/\.(stl|ply)$/i.test(file.name)) return setMessage("Choose an STL or PLY file.")
    setMessage("Uploading…")
    const name = `${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`
    try {
      await storage.upload(BUCKET, `${patient}/${name}`, file)
      const { error } = await supabase.from("patient_scans").insert({ patient_slug: patient, name })
      if (error) throw error
      setMessage("")
      await refresh()
      setOpen(name)
    } catch {
      setMessage("The scan was not uploaded.")
    }
  }

  useEffect(() => {
    const el = holder.current
    if (!open || !el) return
    let stopped = false
    let frame = 0
    let cleanup = () => {}
    void (async () => {
      const response = await fetch(await storage.createSignedUrl(BUCKET, `${patient}/${open}`))
      if (!response.ok) return setMessage("The scan could not be opened.")
      const buffer = await response.arrayBuffer()
      if (stopped) return
      const geometry = /\.ply$/i.test(open) ? new PLYLoader().parse(buffer) : new STLLoader().parse(buffer)
      geometry.center()
      geometry.computeVertexNormals()
      geometry.computeBoundingSphere()
      const size = geometry.boundingSphere?.radius || 1
      const scene = new THREE.Scene()
      const camera = new THREE.PerspectiveCamera(45, el.clientWidth / 360, size / 100, size * 100)
      camera.position.set(0, 0, size * 2.8)
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
      renderer.setSize(el.clientWidth, 360)
      el.replaceChildren(renderer.domElement)
      const material = new THREE.MeshStandardMaterial({ color: 0xe8ddc8, roughness: 0.5, side: THREE.DoubleSide, vertexColors: !!geometry.getAttribute("color") })
      const light = new THREE.DirectionalLight(0xffffff, 1.6)
      camera.add(light)
      scene.add(new THREE.Mesh(geometry, material), camera, new THREE.AmbientLight(0xffffff, 0.8))
      const controls = new OrbitControls(camera, renderer.domElement)
      const draw = () => { controls.update(); renderer.render(scene, camera); frame = requestAnimationFrame(draw) }
      draw()
      cleanup = () => { controls.dispose(); geometry.dispose(); material.dispose(); renderer.dispose(); el.replaceChildren() }
    })().catch(() => setMessage("That file could not be read as a 3D scan."))
    return () => { stopped = true; cancelAnimationFrame(frame); cleanup() }
  }, [open, patient])

  return (
    <section>
      <h2>3D scans</h2>
      {!patient && <p>Choose a patient above to see their scans.</p>}
      {patient && <input type="file" accept=".stl,.ply" aria-label="Upload scan" onChange={(e) => void upload(e.target.files?.[0])} />}
      {message && <p role="status">{message}</p>}
      {files.map((f) => <button key={f} type="button" onClick={() => setOpen(f)}>{f.replace(/^\d+-/, "")}</button>)}
      <div ref={holder} style={{ touchAction: "none" }} />
    </section>
  )
}
