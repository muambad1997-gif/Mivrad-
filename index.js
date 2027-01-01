// MIVRAD / GestDept — serveur de production unifié.
// Un seul domaine : / = application (build Expo statique), /site = site vitrine, /api = backend.
// Déploiement : fly launch && fly deploy — voir DEPLOY.md
const fastify = require("fastify")({ logger: true })
const path = require("path")
const crypto = require("crypto")
const Database = require("better-sqlite3")

const dbPath = process.env.MIVRAD_DB || path.join(__dirname, "mivrad.sqlite")
const db = new Database(dbPath)
db.pragma("journal_mode = WAL")
db.pragma("foreign_keys = ON")
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('responsible','member')),
    department_id INTEGER,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS records (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    data TEXT NOT NULL,
    created_by INTEGER REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS records_type_idx ON records(type);
  CREATE TABLE IF NOT EXISTS friendships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requester_id INTEGER NOT NULL REFERENCES users(id),
    addressee_id INTEGER NOT NULL REFERENCES users(id),
    status TEXT NOT NULL CHECK(status IN ('pending','accepted','refused')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL REFERENCES users(id),
    recipient_id INTEGER NOT NULL REFERENCES users(id),
    body TEXT,
    attachment TEXT,
    read_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE INDEX IF NOT EXISTS messages_pair_idx ON messages(sender_id, recipient_id);
`)
db.exec(`CREATE TABLE IF NOT EXISTS posts (id INTEGER PRIMARY KEY AUTOINCREMENT, author_id INTEGER NOT NULL REFERENCES users(id), body TEXT, link TEXT, photo TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP); CREATE TABLE IF NOT EXISTS post_comments (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL REFERENCES posts(id), author_id INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);`)
const columns = db.prepare("PRAGMA table_info(users)").all().map((column) => column.name)
if (!columns.includes("phone")) db.exec("ALTER TABLE users ADD COLUMN phone TEXT")
if (!columns.includes("pin_hash")) db.exec("ALTER TABLE users ADD COLUMN pin_hash TEXT")
if (!columns.includes("photo")) db.exec("ALTER TABLE users ADD COLUMN photo TEXT")
if (!columns.includes("permissions")) db.exec("ALTER TABLE users ADD COLUMN permissions TEXT")
if (!columns.includes("dept_role")) db.exec("ALTER TABLE users ADD COLUMN dept_role TEXT DEFAULT 'membre'")
if (!columns.includes("joined_departments")) db.exec("ALTER TABLE users ADD COLUMN joined_departments TEXT DEFAULT '[]'")
if (!columns.includes("alerts_read_at")) db.exec("ALTER TABLE users ADD COLUMN alerts_read_at TEXT")
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS users_phone_unique_idx ON users(phone) WHERE phone IS NOT NULL")

const hashSecret = (secret, salt = crypto.randomBytes(16).toString("hex")) => `${salt}:${crypto.scryptSync(secret, salt, 64).toString("hex")}`
const verifySecret = (secret, stored) => {
  if (!stored || typeof secret !== "string") return false
  const [salt, expected] = stored.split(":")
  if (!salt || !expected) return false
  const actual = crypto.scryptSync(secret, salt, 64)
  const expectedBuffer = Buffer.from(expected, "hex")
  return actual.length === expectedBuffer.length && crypto.timingSafeEqual(actual, expectedBuffer)
}
const normalizePhone = (phone) => typeof phone === "string" ? phone.trim().replace(/[\s()-]/g, "") : ""
const validPhone = (phone) => /^\+?[1-9]\d{7,14}$/.test(phone)
const validPin = (pin) => typeof pin === "string" && /^\d{4}$/.test(pin)
const safeUser = (user) => ({
  id: user.id, name: user.name, phone: user.phone, role: user.role,
  departmentId: user.department_id, photo: user.photo || "",
  permissions: user.permissions ? JSON.parse(user.permissions) : null,
  deptRole: user.dept_role || (user.role === "responsible" ? "responsable" : "membre"),
  createdAt: user.created_at,
})

function ensureDepartment() {
  const dept = db.prepare("SELECT id, data FROM records WHERE type = 'departments' ORDER BY id LIMIT 1").get()
  if (dept) {
    const data = JSON.parse(dept.data)
    if (!data.linkageCode) {
      const code = process.env.MIVRAD_DEPT_CODE || "4827"
      db.prepare("UPDATE records SET data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(JSON.stringify({ ...data, linkageCode: code }), dept.id)
    }
    return dept.id
  }
  const code = process.env.MIVRAD_DEPT_CODE || "4827"
  const result = db.prepare("INSERT INTO records(type,data) VALUES('departments',?)").run(JSON.stringify({
    organization: "Église La Grâce", orgType: "église", name: "Département Chorale", linkageCode: code,
  }))
  return Number(result.lastInsertRowid)
}
const departmentId = ensureDepartment()
const seedUsers = [
  { name: "Joseph Kabila M.", phone: process.env.MIVRAD_DEMO_RESPONSIBLE_PHONE || "+243810000001", pin: process.env.MIVRAD_DEMO_RESPONSIBLE_PIN || "2468", role: "responsible" },
  { name: "Marie Lumba", phone: process.env.MIVRAD_DEMO_MEMBER_PHONE || "+243820000002", pin: process.env.MIVRAD_DEMO_MEMBER_PIN || "1357", role: "member" },
]
for (const user of seedUsers) {
  const existing = db.prepare("SELECT id FROM users WHERE phone = ?").get(user.phone)
  if (existing) {
    db.prepare("UPDATE users SET pin_hash = COALESCE(pin_hash, ?), department_id = COALESCE(department_id, ?), role = ? WHERE id = ?").run(hashSecret(user.pin), departmentId, user.role, existing.id)
  } else {
    const legacyEmail = `${user.phone.replace(/\D/g, "") || crypto.randomUUID()}@phone.mivrad.invalid`
    db.prepare("INSERT INTO users(name,email,password_hash,role,department_id,phone,pin_hash) VALUES(?,?,?,?,?,?,?)")
      .run(user.name, legacyEmail, hashSecret(user.pin), user.role, departmentId, user.phone, hashSecret(user.pin))
  }
}

// Application Expo (build statique) à la racine, site vitrine sous /site.
fastify.register(require("@fastify/static"), { root: path.join(__dirname, "webapp"), prefix: "/" })
fastify.register(require("@fastify/static"), { root: path.join(__dirname, "public", "site"), prefix: "/site/", decorateReply: false })
fastify.addHook("onSend", async (request, reply, payload) => { const url = request.url.split("?")[0]; if (url.startsWith("/_expo/")) reply.header("Cache-Control", "public, max-age=31536000, immutable"); else if (url === "/" || url.endsWith(".html")) reply.header("Cache-Control", "no-cache"); return payload })
fastify.register(require("@fastify/cors"), { origin: true })
fastify.register(require("@fastify/rate-limit"), { global: false })
fastify.register(require("@fastify/jwt"), { secret: process.env.JWT_SECRET || "CHANGEZ-CE-SECRET-EN-PRODUCTION" })
fastify.register(require("./newsletter-route"))
fastify.addHook("onClose", async () => db.close())

const auth = async (request, reply) => {
  try { await request.jwtVerify() } catch { return reply.code(401).send({ error: "Authentication required" }) }
}
const responsible = async (request, reply) => {
  await auth(request, reply)
  if (reply.sent) return
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  if (user.role !== "responsible" && user.dept_role !== "responsable") return reply.code(403).send({ error: "Droit Responsable requis" })
  request.user = { ...request.user, role: user.role, sub: String(user.id) }
}
const currentUser = (request) => db.prepare("SELECT * FROM users WHERE id = ?").get(Number(request.user.sub))
const tokenFor = (user) => fastify.jwt.sign({ sub: String(user.id), role: user.role })
const getDepartment = (id) => {
  if (!id) return null
  const row = db.prepare("SELECT * FROM records WHERE type = 'departments' AND id = ?").get(id)
  return row ? { id: row.id, ...JSON.parse(row.data) } : null
}
const stampDepartment = (user, data) => {
  if (user.role !== "responsible") return { ...data, departmentId: user.department_id }
  const deptId = Number(data.departmentId) || user.department_id
  const { departmentId: _ignored, ...rest } = data
  return { ...rest, departmentId: deptId || null }
}

// La racine sert l'app ; /site sert la vitrine (depuis public/site).
fastify.get("/", async (request, reply) => reply.sendFile("index.html", path.join(__dirname, "webapp")))
fastify.get("/site", async (request, reply) => reply.redirect("/site/"))

fastify.get("/api/health", async () => ({ status: "ok" }))

fastify.post("/api/auth/register", async (request, reply) => {
  const name = typeof request.body?.name === "string" ? request.body.name.trim() : ""
  const phone = normalizePhone(request.body?.phone)
  const pin = request.body?.pin
  const photo = typeof request.body?.photo === "string" ? request.body.photo.slice(0, 300000) : ""
  if (!name || name.length > 100 || !validPhone(phone) || !validPin(pin)) return reply.code(400).send({ error: "Nom, téléphone valide et PIN à 4 chiffres requis" })
  try {
    const result = db.prepare("INSERT INTO users(name,email,password_hash,role,department_id,phone,pin_hash,photo) VALUES(?,?,?,?,?,?,?,?)")
      .run(name, `${phone.replace(/\D/g, "")}@phone.mivrad.invalid`, hashSecret(pin), "member", null, phone, hashSecret(pin), photo)
    const user = db.prepare("SELECT * FROM users WHERE id = ?").get(result.lastInsertRowid)
    return reply.code(201).send({ token: tokenFor(user), user: safeUser(user) })
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") return reply.code(409).send({ error: "Ce téléphone est déjà inscrit" })
    throw error
  }
})
fastify.post("/api/auth/login", async (request, reply) => {
  const phone = normalizePhone(request.body?.phone)
  const pin = request.body?.pin
  if (!validPhone(phone) || !validPin(pin)) return reply.code(400).send({ error: "Téléphone valide et PIN à 4 chiffres requis" })
  const user = db.prepare("SELECT * FROM users WHERE phone = ?").get(phone)
  if (!user || !verifySecret(pin, user.pin_hash)) return reply.code(401).send({ error: "Téléphone ou PIN incorrect" })
  return { token: tokenFor(user), user: safeUser(user) }
})
fastify.get("/api/auth/me", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  return { user: safeUser(user), department: getDepartment(user.department_id) }
})
fastify.post("/api/auth/photo", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  const photo = typeof request.body?.photo === "string" ? request.body.photo.slice(0, 300000) : ""
  db.prepare("UPDATE users SET photo = ? WHERE id = ?").run(photo, user.id)
  return { user: safeUser({ ...user, photo }) }
})
fastify.patch("/api/auth/me", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  const name = typeof request.body?.name === "string" && request.body.name.trim() ? request.body.name.trim().slice(0, 100) : user.name
  const photo = typeof request.body?.photo === "string" ? request.body.photo.slice(0, 300000) : user.photo || ""
  db.prepare("UPDATE users SET name = ?, photo = ? WHERE id = ?").run(name, photo, user.id)
  return { user: safeUser({ ...user, name, photo }) }
})
fastify.post("/api/auth/join-department", { preHandler: auth }, async (request, reply) => {
  const code = request.body?.linkageCode
  if (typeof code !== "string" || !/^\d{4}$/.test(code)) return reply.code(400).send({ error: "Le code de liaison doit contenir 4 chiffres" })
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  const dept = db.prepare("SELECT id FROM records WHERE type = 'departments' AND json_extract(data, '$.linkageCode') = ?").get(code)
  if (!dept) return reply.code(404).send({ error: "Code de département inconnu" })
  const joined = new Set(user.joined_departments ? JSON.parse(user.joined_departments) : [])
  joined.add(dept.id)
  db.prepare("UPDATE users SET department_id = ?, joined_departments = ? WHERE id = ?").run(dept.id, JSON.stringify([...joined]), user.id)
  return { user: safeUser(db.prepare("SELECT * FROM users WHERE id = ?").get(user.id)), department: getDepartment(dept.id) }
})
fastify.post("/api/auth/leave-department", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  if (user.role === "responsible") return reply.code(403).send({ error: "Le Responsable N°1 ne peut pas quitter son département" })
  db.prepare("UPDATE users SET department_id = NULL, permissions = NULL, dept_role = 'membre' WHERE id = ?").run(user.id)
  return { user: safeUser({ ...user, department_id: null, permissions: null }) }
})
fastify.post("/api/auth/switch-department", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  const deptId = Number(request.body?.departmentId)
  const row = db.prepare("SELECT * FROM records WHERE type = 'departments' AND id = ?").get(deptId)
  if (!row) return reply.code(404).send({ error: "Département introuvable" })
  const mine = row.created_by === user.id || (user.joined_departments ? JSON.parse(user.joined_departments) : []).includes(deptId)
  if (!mine) return reply.code(403).send({ error: "Vous n'appartenez pas à ce département" })
  db.prepare("UPDATE users SET department_id = ? WHERE id = ?").run(deptId, user.id)
  return { user: safeUser(db.prepare("SELECT * FROM users WHERE id = ?").get(user.id)), department: getDepartment(deptId) }
})

fastify.post("/api/departments", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  const body = request.body || {}
  const organization = typeof body.organization === "string" ? body.organization.trim().slice(0, 120) : ""
  const orgType = ["église", "ONG", "entreprise"].includes(body.orgType) ? body.orgType : "église"
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 120) : ""
  const contacts = typeof body.contacts === "string" ? body.contacts.trim().slice(0, 200) : ""
  const confirmPin = body.confirmPin
  if (!organization || !name || !contacts || !validPin(confirmPin)) return reply.code(400).send({ error: "Organisation, type, département, coordonnées et confirmation du PIN requis" })
  if (!verifySecret(confirmPin, user.pin_hash)) return reply.code(403).send({ error: "Confirmation : PIN incorrect" })
  let code
  do { code = String(crypto.randomInt(1000, 10000)) } while (db.prepare("SELECT id FROM records WHERE type = 'departments' AND json_extract(data, '$.linkageCode') = ?").get(code))
  const collaborators = Array.isArray(body.collaborators)
    ? body.collaborators.slice(0, 50).map((c) => ({
        name: typeof c?.name === "string" ? c.name.trim().slice(0, 100) : "",
        phone: normalizePhone(c?.phone || ""),
      })).filter((c) => c.name && validPhone(c.phone))
    : []
  const record = { organization, orgType, name, contacts, linkageCode: code, collaborators }
  const result = db.prepare("INSERT INTO records(type,data,created_by) VALUES('departments',?,?)").run(JSON.stringify(record), user.id)
  const joined = new Set(user.joined_departments ? JSON.parse(user.joined_departments) : [])
  joined.add(Number(result.lastInsertRowid))
  db.prepare("UPDATE users SET department_id = ?, role = 'responsible', dept_role = 'responsable', permissions = NULL, joined_departments = ? WHERE id = ?").run(result.lastInsertRowid, JSON.stringify([...joined]), user.id)
  return reply.code(201).send({ data: { id: result.lastInsertRowid, ...record }, user: safeUser(db.prepare("SELECT * FROM users WHERE id = ?").get(user.id)) })
})
fastify.get("/api/departments/by-code/:code", { preHandler: auth }, async (request, reply) => {
  const row = db.prepare("SELECT id, data FROM records WHERE type = 'departments' AND json_extract(data, '$.linkageCode') = ?").get(String(request.params.code))
  if (!row) return reply.code(404).send({ error: "Code de département inconnu" })
  const data = JSON.parse(row.data)
  return { data: { id: row.id, organization: data.organization, orgType: data.orgType, name: data.name, linkageCode: data.linkageCode } }
})
fastify.get("/api/departments", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  const mine = getDepartment(user.department_id)
  if (!mine) return { data: [] }
  if (user.role === "responsible") {
    const row = db.prepare("SELECT * FROM records WHERE type = 'departments' AND id = ?").get(user.department_id)
    return { data: [{ id: row.id, ...JSON.parse(row.data), createdBy: row.created_by }] }
  }
  const { linkageCode: _hidden, ...memberView } = mine
  return { data: [memberView] }
})
fastify.get("/api/my-departments", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  const memberships = db.prepare("SELECT * FROM records WHERE type = 'departments' ORDER BY id DESC").all()
  const created = memberships.filter((r) => r.created_by === user.id)
  const joinedIds = (user.joined_departments ? JSON.parse(user.joined_departments) : [])
  const joined = memberships.filter((r) => joinedIds.includes(r.id) && r.created_by !== user.id)
  const shape = (row, relation) => {
    const data = JSON.parse(row.data)
    return { id: row.id, organization: data.organization, orgType: data.orgType, name: data.name, relation, current: user.department_id === row.id, createdAt: row.created_at }
  }
  return {
    data: [...created.map((r) => shape(r, "créé")), ...joined.map((r) => shape(r, "rejoint"))],
    count: created.length + joined.length,
  }
})

const resourceTypes = ["members", "activities", "attendance", "finance", "announcements", "alerts"]
for (const type of resourceTypes) {
  fastify.get(`/api/${type}`, { preHandler: auth }, async (request, reply) => {
    const user = currentUser(request)
    if (!user) return reply.code(401).send({ error: "User no longer exists" })
    if (type === "members") {
      if (!user.department_id) return { data: [] }
      const rows = db.prepare("SELECT * FROM users WHERE department_id = ? ORDER BY CASE role WHEN 'responsible' THEN 0 ELSE 1 END, id").all(user.department_id)
      const dept = getDepartment(user.department_id)
      const pending = (dept?.collaborators || []).map((c, i) => ({
        id: `pending-${dept.id}-${i}`, name: c.name, phone: c.phone, role: "member",
        departmentId: dept.id, photo: "", permissions: null, createdAt: null, number: 0, pending: true,
      }))
      const real = rows.map((row, index) => ({ ...safeUser(row), number: index + 1 }))
      const all = [...real, ...pending]
      let n = 1
      for (const item of all) item.number = n++
      return { data: all }
    }
    const departmentFilter = user.role === "responsible" ? (Number(request.query?.departmentId) || user.department_id) : user.department_id
    if (!departmentFilter) return { data: [] }
    if (type === "finance" && !canSeeFinance(user)) return reply.code(403).send({ error: "Caisse visible uniquement par le Responsable et le Caissier" })
    const rows = db.prepare("SELECT * FROM records WHERE type = ? AND json_extract(data, '$.departmentId') = ? ORDER BY id DESC").all(type, departmentFilter)
    return { data: rows.map((row) => ({ id: row.id, ...JSON.parse(row.data), createdBy: row.created_by, createdAt: row.created_at, updatedAt: row.updated_at })) }
  })
  fastify.post(`/api/${type}`, { preHandler: auth }, async (request, reply) => {
    const user = currentUser(request)
    if (!user) return reply.code(401).send({ error: "User no longer exists" })
    const data = request.body
    if (!data || typeof data !== "object" || Array.isArray(data)) return reply.code(400).send({ error: "A JSON object is required" })
    if (type === "activities" && !roleCan(user, "activities")) return reply.code(403).send({ error: "Droit requis : Responsable ou Communicateur" })
    if (type === "attendance" && !roleCan(user, "attendance")) return reply.code(403).send({ error: "Droit requis : Responsable, Communicateur ou Chargé de rappel" })
    if (type === "finance" && !roleCan(user, "finance")) return reply.code(403).send({ error: "Droit requis : Responsable ou Caissier" })
    if (!user.department_id) return reply.code(403).send({ error: "Rejoignez d'abord un département" })
    if ((type === "announcements" || type === "alerts") && !roleCan(user, "publish")) return reply.code(403).send({ error: "Droit requis : Responsable ou Communicateur" })
    if (type === "activities" && (!data.name || !data.date)) return reply.code(400).send({ error: "Nom et date requis" })
    if (type === "attendance" && !data.date) return reply.code(400).send({ error: "Date requise" })
    if (type === "finance" && (!data.kind || (Number(data.amount) || 0) === 0)) return reply.code(400).send({ error: "Type et montant requis" })
    if (type === "finance" && data.kind === "sortie" && !String(data.justification || "").trim()) return reply.code(400).send({ error: "Justification obligatoire pour une sortie" })
    const record = stampDepartment(user, data)
    if (record.departmentId === null) return reply.code(400).send({ error: "departmentId requis pour le responsable" })
    const result = db.prepare("INSERT INTO records(type,data,created_by) VALUES(?,?,?)").run(type, JSON.stringify(record), user.id)
    const saved = { id: Number(result.lastInsertRowid), ...record, createdBy: user.id }
    if (type === "finance") {
      const label = record.kind === "sortie" ? "Sortie de caisse" : record.kind === "caisse" ? "Caisse" : record.kind === "cotisation" ? "Cotisation" : "Contribution"
      db.prepare("INSERT INTO records(type,data,created_by) VALUES('alerts',?,?)").run(JSON.stringify({
        departmentId: record.departmentId, kind: "finance", title: label,
        message: `${user.name} a enregistré ${label} de ${Number(record.amount).toLocaleString("fr-FR")} ${record.currency || "FC"} le ${record.date}.`,
        memberId: record.memberId || null, date: record.date,
      }), user.id)
    }
    return reply.code(201).send({ data: saved })
  })
  fastify.patch(`/api/${type}/:id`, { preHandler: responsible }, async (request, reply) => {
    const id = Number(request.params.id)
    const row = db.prepare("SELECT * FROM records WHERE id = ? AND type = ?").get(id, type)
    if (!row) return reply.code(404).send({ error: "Record not found" })
    const patch = request.body
    if (!patch || typeof patch !== "object" || Array.isArray(patch)) return reply.code(400).send({ error: "A JSON object is required" })
    const data = { ...JSON.parse(row.data), ...patch }
    db.prepare("UPDATE records SET data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(JSON.stringify(data), id)
    return { data: { id, ...data, createdBy: row.created_by } }
  })
  fastify.delete(`/api/${type}/:id`, { preHandler: responsible }, async (request, reply) => {
    const result = db.prepare("DELETE FROM records WHERE id = ? AND type = ?").run(Number(request.params.id), type)
    if (!result.changes) return reply.code(404).send({ error: "Record not found" })
    return reply.code(204).send()
  })
}

// ————— Rôles départementaux —————
const DEPT_ROLES = ["responsable", "caissier", "communicateur", "rappel", "membre"]
const ROLE_LABELS = { responsable: "Responsable", caissier: "Caissier", communicateur: "Communicateur", rappel: "Chargé de rappel", membre: "Membre" }
function roleCan(user, area) {
  const r = user.dept_role || (user.role === "responsible" ? "responsable" : "membre")
  if (r === "responsable") return true
  if (r === "caissier") return area === "finance"
  if (r === "communicateur") return area === "publish" || area === "activities" || area === "attendance"
  if (r === "rappel") return area === "attendance" || area === "remind"
  return false
}
const canSeeFinance = (user) => {
  const r = user.dept_role || (user.role === "responsible" ? "responsable" : "membre")
  return r === "responsable" || r === "caissier"
}

fastify.post("/api/members/:id/role", { preHandler: responsible }, async (request, reply) => {
  const actor = currentUser(request)
  const target = db.prepare("SELECT * FROM users WHERE id = ? AND department_id = ?").get(Number(request.params.id), actor.department_id)
  if (!target) return reply.code(404).send({ error: "Membre introuvable dans votre département" })
  if (target.id === actor.id) return reply.code(400).send({ error: "Vous ne pouvez pas changer votre propre rôle" })
  const newRole = request.body?.role
  if (!DEPT_ROLES.includes(newRole)) return reply.code(400).send({ error: "Rôle inconnu" })
  if (newRole === "responsable") {
    db.prepare("UPDATE users SET role = 'member', dept_role = 'membre' WHERE id = ?").run(actor.id)
  }
  db.prepare("UPDATE users SET dept_role = ?, role = ?, permissions = NULL WHERE id = ?").run(newRole, newRole === "responsable" ? "responsible" : "member", target.id)
  db.prepare("INSERT INTO records(type,data,created_by) VALUES('alerts',?,?)").run(JSON.stringify({
    departmentId: target.department_id, kind: "nomination", title: newRole === "responsable" ? "Tu es nommé Responsable" : "Nouveau rôle",
    message: `${actor.name} vous a nommé ${ROLE_LABELS[newRole]}. Vos accès ont changé immédiatement.`,
    nomineeId: target.id, role: newRole,
  }), actor.id)
  return { user: safeUser(db.prepare("SELECT * FROM users WHERE id = ?").get(target.id)) }
})
fastify.post("/api/members/:id/revoke", { preHandler: responsible }, async (request, reply) => {
  const actor = currentUser(request)
  const target = db.prepare("SELECT * FROM users WHERE id = ? AND department_id = ?").get(Number(request.params.id), actor.department_id)
  if (!target) return reply.code(404).send({ error: "Membre introuvable dans votre département" })
  if (target.id === actor.id) return reply.code(400).send({ error: "Impossible sur vous-même" })
  db.prepare("UPDATE users SET dept_role = 'membre', role = 'member', permissions = NULL WHERE id = ?").run(target.id)
  db.prepare("INSERT INTO records(type,data,created_by) VALUES('alerts',?,?)").run(JSON.stringify({
    departmentId: target.department_id, kind: "nomination", title: "Droits retirés",
    message: `${actor.name} a retiré vos responsabilités. Vous êtes simple Membre : accès fermé immédiatement.`,
    nomineeId: target.id, role: "membre",
  }), actor.id)
  return { user: safeUser(db.prepare("SELECT * FROM users WHERE id = ?").get(target.id)) }
})
fastify.post("/api/members/:id/remove", { preHandler: responsible }, async (request, reply) => {
  const actor = currentUser(request)
  const target = db.prepare("SELECT * FROM users WHERE id = ? AND department_id = ?").get(Number(request.params.id), actor.department_id)
  if (!target) return reply.code(404).send({ error: "Membre introuvable dans votre département" })
  if (target.id === actor.id) return reply.code(400).send({ error: "Impossible sur vous-même" })
  db.prepare("UPDATE users SET department_id = NULL, dept_role = 'membre', permissions = NULL WHERE id = ?").run(target.id)
  return { ok: true }
})
fastify.post("/api/reminders", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  if (!roleCan(user, "remind")) return reply.code(403).send({ error: "Droit de rappel requis (Chargé de rappel ou Responsable)" })
  const message = typeof request.body?.message === "string" ? request.body.message.trim().slice(0, 300) : ""
  if (!message) return reply.code(400).send({ error: "Message de rappel requis" })
  db.prepare("INSERT INTO records(type,data,created_by) VALUES('alerts',?,?)").run(JSON.stringify({
    departmentId: user.department_id, kind: "rappel", title: "Rappel", message: `${user.name} : ${message}`,
  }), user.id)
  return reply.code(201).send({ ok: true })
})

fastify.post("/api/announcements/:id/reactions", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  const row = db.prepare("SELECT * FROM records WHERE type = 'announcements' AND id = ?").get(Number(request.params.id))
  if (!row) return reply.code(404).send({ error: "Communiqué introuvable" })
  const announcement = JSON.parse(row.data)
  if (user.role !== "responsible" && user.department_id !== announcement.departmentId) return reply.code(403).send({ error: "Communiqué d'un autre département" })
  const reaction = typeof request.body?.reaction === "string" ? request.body.reaction : ""
  const comment = typeof request.body?.comment === "string" ? request.body.comment.trim().slice(0, 500) : ""
  if (!reaction && !comment) return reply.code(400).send({ error: "Réaction ou commentaire requis" })
  const allowed = ["aimer", "lu", "serai_la", "pas_la", "empeche", "malade"]
  if (reaction && !allowed.includes(reaction)) return reply.code(400).send({ error: "Réaction inconnue" })
  const reactions = announcement.reactions || {}
  const mine = reactions[user.id] || {}
  const updated = { ...reactions, [user.id]: { ...mine, ...(reaction ? { reaction } : {}), ...(comment ? { comment, commentAt: new Date().toISOString() } : {}) } }
  db.prepare("UPDATE records SET data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(JSON.stringify({ ...announcement, reactions: updated }), row.id)
  if (reaction && announcement.departmentId) {
    const labels = { aimer: "Aimer", lu: "J'ai lu", serai_la: "Je serai là", pas_la: "Je ne serai pas là", empeche: "Empêché", malade: "Malade" }
    db.prepare("INSERT INTO records(type,data,created_by) VALUES('alerts',?,?)").run(JSON.stringify({
      departmentId: announcement.departmentId, kind: "reaction", title: "Réaction au communiqué",
      message: `${user.name} a réagi : ${labels[reaction]}.`, announcementId: row.id,
    }), user.id)
  }
  return { data: { reactions: updated } }
})
fastify.post("/api/alerts/:id/acknowledge", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  const row = db.prepare("SELECT * FROM records WHERE type = 'alerts' AND id = ?").get(Number(request.params.id))
  if (!row) return reply.code(404).send({ error: "Alerte introuvable" })
  const data = JSON.parse(row.data)
  const answer = request.body?.answer
  if (!["merci", "accepte"].includes(answer)) return reply.code(400).send({ error: "Réponse invalide (merci/accepte)" })
  data.acknowledgments = { ...(data.acknowledgments || {}), [user.id]: answer }
  db.prepare("UPDATE records SET data = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(JSON.stringify(data), row.id)
  return { data }
})
fastify.post("/api/reclamations", { preHandler: auth }, async (request, reply) => {
  const user = currentUser(request)
  if (!user) return reply.code(401).send({ error: "User no longer exists" })
  const kind = request.body?.kind === "reclamation" ? "reclamation" : null
  const message = typeof request.body?.message === "string" ? request.body.message.trim().slice(0, 500) : ""
  if (!kind || !message) return reply.code(400).send({ error: "Message de réclamation requis" })
  if (!user.department_id) return reply.code(403).send({ error: "Rejoignez d'abord un département" })
  const result = db.prepare("INSERT INTO records(type,data,created_by) VALUES('alerts',?,?)").run(JSON.stringify({
    departmentId: user.department_id, kind, title: "Réclamation présence", message, claimantId: user.id,
  }), user.id)
  return reply.code(201).send({ data: { id: Number(result.lastInsertRowid) } })
})

// ————— Espace personnel : amis & messages —————
const friendshipState = (meId, otherId) =>
  db.prepare("SELECT * FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)").get(meId, otherId, otherId, meId)

fastify.get("/api/people", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  if (!me) return reply.code(401).send({ error: "User no longer exists" })
  const search = String(request.query?.search || "").toLowerCase().slice(0, 60)
  const rows = db.prepare("SELECT * FROM users WHERE id != ? ORDER BY name LIMIT 200").all(me.id)
  return {
    data: rows
      .filter((u) => !search || u.name.toLowerCase().includes(search))
      .map((u) => {
        const f = friendshipState(me.id, u.id)
        return { ...safeUser(u), friendship: f ? { id: f.id, status: f.status, outgoing: f.requester_id === me.id } : null }
      }),
  }
})
fastify.get("/api/friend-requests", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const incoming = db.prepare("SELECT f.*, u.name, u.phone, u.photo FROM friendships f JOIN users u ON u.id = f.requester_id WHERE f.addressee_id = ? AND f.status = 'pending'").all(me.id)
  const outgoing = db.prepare("SELECT f.*, u.name, u.phone, u.photo FROM friendships f JOIN users u ON u.id = f.addressee_id WHERE f.requester_id = ? AND f.status = 'pending'").all(me.id)
  const friends = db.prepare(`SELECT u.* FROM users u JOIN friendships f ON (f.requester_id = u.id OR f.addressee_id = u.id)
    WHERE f.status = 'accepted' AND (f.requester_id = ? OR f.addressee_id = ?) AND u.id != ?`).all(me.id, me.id, me.id)
  return {
    incoming: incoming.map((f) => ({ id: f.id, from: { id: f.requester_id, name: f.name, phone: f.phone, photo: f.photo } })),
    outgoing: outgoing.map((f) => ({ id: f.id, to: { id: f.addressee_id, name: f.name, phone: f.phone, photo: f.photo } })),
    friends: friends.map(safeUser),
  }
})
fastify.post("/api/friend-requests", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const targetId = Number(request.body?.userId)
  if (!targetId || targetId === me.id) return reply.code(400).send({ error: "Utilisateur invalide" })
  const target = db.prepare("SELECT * FROM users WHERE id = ?").get(targetId)
  if (!target) return reply.code(404).send({ error: "Personne introuvable" })
  const existing = friendshipState(me.id, targetId)
  if (existing) {
    if (existing.status === "pending" && existing.addressee_id === me.id) {
      db.prepare("UPDATE friendships SET status = 'accepted' WHERE id = ?").run(existing.id)
      return { status: "accepted" }
    }
    return reply.code(409).send({ error: existing.status === "accepted" ? "Déjà amis" : "Demande déjà envoyée" })
  }
  db.prepare("INSERT INTO friendships(requester_id, addressee_id, status) VALUES(?,?,'pending')").run(me.id, targetId)
  return reply.code(201).send({ status: "pending" })
})
fastify.post("/api/friend-requests/:id/accept", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const f = db.prepare("SELECT * FROM friendships WHERE id = ? AND addressee_id = ? AND status = 'pending'").get(Number(request.params.id), me.id)
  if (!f) return reply.code(404).send({ error: "Invitation introuvable" })
  db.prepare("UPDATE friendships SET status = 'accepted' WHERE id = ?").run(f.id)
  return { status: "accepted" }
})
fastify.post("/api/friend-requests/:id/refuse", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const f = db.prepare("SELECT * FROM friendships WHERE id = ? AND addressee_id = ? AND status = 'pending'").get(Number(request.params.id), me.id)
  if (!f) return reply.code(404).send({ error: "Invitation introuvable" })
  db.prepare("DELETE FROM friendships WHERE id = ?").run(f.id)
  return { status: "refused" }
})

const MAX_ATTACHMENT = 2_000_000
fastify.get("/api/messages", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const withUserId = Number(request.query?.with)
  if (!withUserId) {
    const rows = db.prepare("SELECT * FROM messages WHERE sender_id = ? OR recipient_id = ? ORDER BY id DESC LIMIT 500").all(me.id, me.id)
    const convos = {}
    for (const m of rows) {
      const other = m.sender_id === me.id ? m.recipient_id : m.sender_id
      if (!convos[other]) convos[other] = { userId: other, last: m, unread: 0 }
      if (m.recipient_id === me.id && !m.read_at) convos[other].unread++
    }
    const data = Object.values(convos).map((c) => {
      const other = db.prepare("SELECT * FROM users WHERE id = ?").get(c.userId)
      return { userId: c.userId, name: other?.name || "?", photo: other?.photo || "", lastBody: c.last.body, hasAttachment: !!c.last.attachment, unread: c.unread, at: c.last.created_at }
    })
    return { data }
  }
  const other = db.prepare("SELECT * FROM users WHERE id = ?").get(withUserId)
  if (!other) return reply.code(404).send({ error: "Personne introuvable" })
  const f = friendshipState(me.id, withUserId)
  if (!f || f.status !== "accepted") return reply.code(403).send({ error: "Vous devez être amis pour discuter" })
  const rows = db.prepare("SELECT * FROM messages WHERE (sender_id = ? AND recipient_id = ?) OR (sender_id = ? AND recipient_id = ?) ORDER BY id ASC LIMIT 300").all(me.id, withUserId, withUserId, me.id)
  db.prepare("UPDATE messages SET read_at = CURRENT_TIMESTAMP WHERE recipient_id = ? AND sender_id = ? AND read_at IS NULL").run(me.id, withUserId)
  return { data: rows.map((m) => ({ id: m.id, fromMe: m.sender_id === me.id, body: m.body, attachment: m.attachment, at: m.created_at })) }
})
fastify.post("/api/messages", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const to = Number(request.body?.to)
  const body = typeof request.body?.body === "string" ? request.body.body.trim().slice(0, 2000) : ""
  const attachment = typeof request.body?.attachment === "string" && request.body.attachment.startsWith("data:") ? request.body.attachment.slice(0, MAX_ATTACHMENT) : null
  if (!to || (!body && !attachment)) return reply.code(400).send({ error: "Message vide" })
  const f = friendshipState(me.id, to)
  if (!f || f.status !== "accepted") return reply.code(403).send({ error: "Vous devez être amis pour discuter" })
  const result = db.prepare("INSERT INTO messages(sender_id, recipient_id, body, attachment) VALUES(?,?,?,?)").run(me.id, to, body || null, attachment)
  return reply.code(201).send({ data: { id: Number(result.lastInsertRowid) } }
  )
})
fastify.get("/api/badges", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const unreadMessages = db.prepare("SELECT COUNT(*) AS n FROM messages WHERE recipient_id = ? AND read_at IS NULL").get(me.id).n
  let unreadAlerts = 0
  if (me.department_id) {
    const rows = db.prepare("SELECT data, created_at FROM records WHERE type = 'alerts' AND json_extract(data, '$.departmentId') = ? ORDER BY id DESC LIMIT 50").all(me.department_id)
    const lastRead = me.alerts_read_at || ""
    unreadAlerts = rows.filter((r) => r.created_at > lastRead).length
  }
  const pendingRequests = db.prepare("SELECT COUNT(*) AS n FROM friendships WHERE addressee_id = ? AND status = 'pending'").get(me.id).n
  return { messages: unreadMessages, alerts: unreadAlerts, requests: pendingRequests }
})
fastify.post("/api/alerts/read", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  db.prepare("UPDATE users SET alerts_read_at = CURRENT_TIMESTAMP WHERE id = ?").run(me.id)
  return { ok: true }
})
fastify.get("/api/posts", { preHandler: auth }, async (request) => {
  const me = currentUser(request)
  const posts = db.prepare("SELECT p.id, p.body, p.link, p.photo, p.created_at, p.author_id, u.name AS author_name, u.photo AS author_photo FROM posts p JOIN users u ON u.id = p.author_id WHERE p.author_id = ? OR p.author_id IN (SELECT CASE WHEN requester_id = ? THEN addressee_id ELSE requester_id END FROM friendships WHERE status = 'accepted' AND (requester_id = ? OR addressee_id = ?)) ORDER BY p.id DESC LIMIT 100").all(me.id, me.id, me.id, me.id)
  for (const p of posts) p.comments = db.prepare("SELECT c.id, c.body, c.created_at, c.author_id, u.name AS author_name, u.photo AS author_photo FROM post_comments c JOIN users u ON u.id = c.author_id WHERE c.post_id = ? ORDER BY c.id ASC").all(p.id)
  return { data: posts }
})
fastify.post("/api/posts", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const body = typeof request.body?.body === "string" ? request.body.body.trim().slice(0, 2000) : ""
  const link = typeof request.body?.link === "string" ? request.body.link.trim().slice(0, 500) : ""
  const photo = typeof request.body?.photo === "string" ? request.body.photo : ""
  if (!body && !link && !photo) return reply.code(400).send({ error: "Publication vide" })
  if (link && !/^https?:\/\//i.test(link)) return reply.code(400).send({ error: "Lien invalide" })
  const result = db.prepare("INSERT INTO posts (author_id, body, link, photo) VALUES (?, ?, ?, ?)").run(me.id, body || null, link || null, photo || null)
  return reply.code(201).send({ data: { id: result.lastInsertRowid } })
})
fastify.post("/api/posts/:id/comments", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const post = db.prepare("SELECT * FROM posts WHERE id = ?").get(Number(request.params.id))
  if (!post) return reply.code(404).send({ error: "Publication introuvable" })
  const visible = post.author_id === me.id || db.prepare("SELECT id FROM friendships WHERE status = 'accepted' AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))").get(me.id, post.author_id, post.author_id, me.id)
  if (!visible) return reply.code(403).send({ error: "Non autorise" })
  const body = typeof request.body?.body === "string" ? request.body.body.trim().slice(0, 1000) : ""
  if (!body) return reply.code(400).send({ error: "Commentaire vide" })
  const result = db.prepare("INSERT INTO post_comments (post_id, author_id, body) VALUES (?, ?, ?)").run(post.id, me.id, body)
  return reply.code(201).send({ data: { id: result.lastInsertRowid } })
})
fastify.delete("/api/posts/:id", { preHandler: auth }, async (request, reply) => {
  const me = currentUser(request)
  const post = db.prepare("SELECT * FROM posts WHERE id = ? AND author_id = ?").get(Number(request.params.id), me.id)
  if (!post) return reply.code(404).send({ error: "Publication introuvable" })
  db.prepare("DELETE FROM post_comments WHERE post_id = ?").run(post.id)
  db.prepare("DELETE FROM posts WHERE id = ?").run(post.id)
  return { ok: true }
})

fastify.setErrorHandler((error, request, reply) => {
  request.log.error(error)
  reply.code(error.statusCode || 500).send({ error: error.statusCode && error.statusCode < 500 ? error.message : "Internal server error" })
})
const start = async () => {
  try { await fastify.listen({ port: Number(process.env.PORT) || 3000, host: "0.0.0.0" }) }
  catch (error) { fastify.log.error(error); process.exit(1) }
}
if (require.main === module) start()
module.exports = { fastify, db, start }
