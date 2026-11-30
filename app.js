/* BMC — نظام اعتماد طلبات المبيعات
   المسار: المندوب ← المدير المباشر ← المحاسب ← الخزنة ← مدير المبيعات ← يرجع للمندوب معتمد */
(() => {
"use strict";

// ---------- الأدوار والمراحل ----------
// ترتيب الموافقات بيتحفظ في Firebase (config/flow) والأدمن يقدر يغيّره.
// المرحلة الأولى دايمًا "المدير المباشر" (كل مندوب له مديره)، والباقي أي وظايف بالترتيب.
const DEFAULT_FLOW = [{ key: "manager", label: "المدير المباشر" }, { key: "accountant", label: "المحاسب" }, { key: "treasury", label: "الخزنة" }, { key: "sales", label: "مدير المبيعات" }];
const ROLES = {}, JOB_ROLES = [], FLOW = [], NEXT = {}, STEP_LABEL = {}, STEP_SHORT = {}, STEPS = [], BADGE = {}, WAIT_TEXT = {};
let FLOW_STAGES = [], DISPATCH_BY = "warehouse";
// بعد آخر موافقة: المخزن يصرف (إذن صرف) ← المندوب يستلم ويرفع صورة الإيصال ← عملية كاملة
const FIXED_END = [{ key: "warehouse", label: "المخزن (إذن صرف)" }, { key: "receipt", label: "استلام المندوب" }];
const clear = o => Array.isArray(o) ? (o.length = 0) : Object.keys(o).forEach(k => delete o[k]);
function applyFlow(stages, dispatchBy) {
  if (!Array.isArray(stages) || !stages.length || stages[0].key !== "manager") stages = DEFAULT_FLOW;
  DISPATCH_BY = dispatchBy && (dispatchBy === "warehouse" || stages.some(x => x.key === dispatchBy && x.key !== "manager")) ? dispatchBy : "warehouse";
  FLOW_STAGES = stages.map(x => ({ key: x.key, label: x.label }));
  [ROLES, JOB_ROLES, FLOW, NEXT, STEP_LABEL, STEP_SHORT, STEPS, BADGE, WAIT_TEXT].forEach(clear);
  Object.assign(ROLES, { rep: "مندوب مبيعات", manager: "مدير مباشر", admin: "مدير النظام" });
  Object.assign(STEP_LABEL, { rep: "المندوب", result: "النتيجة" }); Object.assign(STEP_SHORT, { rep: "المندوب", result: "النتيجة" });
  const ALL = [...FLOW_STAGES, ...FIXED_END];
  ALL.forEach((x, i) => {
    FLOW.push(x.key);
    if (x.key !== "manager" && x.key !== "receipt" && !(x.key === "warehouse" && DISPATCH_BY !== "warehouse")) ROLES[x.key] = x.key === "warehouse" ? "إذن الصرف (المخزن)" : x.label;
    STEP_LABEL[x.key] = x.label;
    STEP_SHORT[x.key] = x.key === "manager" ? "المدير" : x.key === "warehouse" ? "المخزن" : x.key === "receipt" ? "الاستلام" : x.label.replace(/^مدير\s+/, "");
    NEXT[x.key] = i + 1 < ALL.length ? ALL[i + 1].key : "approved";
    BADGE[x.key] = x.key === "warehouse" ? ["بانتظار صرف المخزن", "blue"] : x.key === "receipt" ? ["اتصرف – بانتظار الاستلام", "blue"] : ["بانتظار " + (x.key === "manager" ? "المدير" : x.label), "amber"];
    const prev = i ? ALL[i - 1] : null;
    WAIT_TEXT[x.key] = x.key === "manager" ? r => "بانتظار موافقة " + esc(r.managerName)
      : x.key === "receipt" ? () => "اتصرف من المخزن، بانتظار استلام المندوب وصورة الإيصال"
      : () => `وافق ${prev.key === "manager" ? "المدير" : esc(prev.label)}، بانتظار ${esc(x.key === "warehouse" ? "صرف المخزن" : x.label)}`;
  });
  JOB_ROLES.push("rep", ...FLOW.filter(k => k !== "receipt" && !(k === "warehouse" && DISPATCH_BY !== "warehouse")));
  STEPS.push("rep", ...FLOW, "result");
  BADGE.approved = ["عملية كاملة ✅", "green"]; BADGE.rejected = ["مرفوض", "red"];
}
// الشكل اللي بيتحفظ في Firebase، ومنه قواعد الحماية بتعرف المرحلة الجاية
const flowDoc = (stages, dispatchBy = DISPATCH_BY) => {
  const all = [...stages, ...FIXED_END];
  if (dispatchBy !== "warehouse" && !stages.some(x => x.key === dispatchBy)) dispatchBy = "warehouse";
  return {
    stages, dispatchBy, next: Object.fromEntries(all.map((x, i) => [x.key, i + 1 < all.length ? all[i + 1].key : "approved"])),
    readers: [...new Set([...stages.filter(x => x.key !== "manager").map(x => x.key), "warehouse", dispatchBy])]
  };
};
applyFlow(DEFAULT_FLOW);

// ---------- أدوات صغيرة ----------
const $ = (s, root = document) => root.querySelector(s);
const ic = (n, size = 20, st = "") => `<span class="ic" style="width:${size}px;height:${size}px;${st}">${ICONS[n] || ""}</span>`;
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const fmt = ts => { const d = new Date(ts); return d.toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString("ar-EG-u-nu-latn", { hour: "numeric", minute: "2-digit" }); };
const ago = ts => { const m = Math.max(1, Math.round((Date.now() - ts) / 6e4)); if (m < 60) return `منذ ${m} د`; const h = Math.round(m / 60); return h < 24 ? `منذ ${h} ساعة` : `منذ ${Math.round(h / 24)} يوم`; };
const toEmail = u => { u = u.trim().toLowerCase().replace(/\s+/g, ""); return u.includes("@") ? u : u + "@" + EMAIL_DOMAIN; };
const monthKey = (ts = Date.now()) => { const d = new Date(ts); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };
const monthName = k => { const [y, m] = k.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("ar-EG-u-nu-latn", { month: "long", year: "numeric" }); };
const lastMonths = (n = 12) => { const d = new Date(), out = []; for (let i = 0; i < n; i++) out.push(monthKey(new Date(d.getFullYear(), d.getMonth() - i, 1))); return out; };
const RL = u => (u && Array.isArray(u.roles) && u.roles.length ? u.roles : [u && u.role].filter(Boolean));
const hasR = (u, r) => RL(u).includes(r);
// يختار الوظيفة اللي هيشتغل بيها (آخر وحدة اختارها على الموبايل ده)
function pickRole(u) {
  if (!u) return u; const roles = RL(u); let saved = null;
  try { saved = localStorage.getItem("bmc_role_" + u.id); } catch {}
  return { ...u, roles, role: roles.includes(saved) ? saved : roles[0] };
}
const entry = (stage, action, user, note, ts) => ({ stage, action, by: user.name, role: user.role, uid: user.id, note: note || "", ts });
function toast(msg) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.classList.add("show"), 10);
  setTimeout(() => { t.classList.remove("show"); setTimeout(() => t.remove(), 300); }, 2600);
}
// تصغير صورة الفاتورة قبل الرفع (أقصى ضلع 1100px، JPEG)
function shrinkImage(file, max = 1100, q = 0.6) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      res(c.toDataURL("image/jpeg", q));
    };
    img.onerror = () => rej(new Error("تعذر قراءة الصورة")); img.src = url;
  });
}
const placeholderImg = () => "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="330" height="420"><rect width="330" height="420" fill="#eef2f7"/><rect x="14" y="14" width="302" height="392" rx="10" fill="#fff"/><rect x="30" y="34" width="90" height="16" rx="4" fill="#0b2545"/>' + [0, 1, 2, 3, 4].map(r => `<rect x="30" y="${150 + r * 34}" width="${120 + r * 23 % 90}" height="9" rx="4" fill="#cbd5e1"/>`).join("") + "</svg>");

// ---------- Firebase ----------
function firebaseBackend(cfg) {
  firebase.initializeApp(cfg);
  const auth = firebase.auth(), db = firebase.firestore();
  const profile = async uid => {
    const d = await db.collection("users").doc(uid).get();
    if (!d.exists) throw new Error("الحساب غير مسجل في النظام. اطلب من المسؤول إضافة صلاحيتك.");
    if (d.data().active === false) throw new Error("الحساب ده موقوف. كلم مدير النظام.");
    return { id: uid, ...d.data() };
  };
  // تطبيق Firebase تاني للأدمن: يعمل/يعدّل حسابات من غير ما الأدمن نفسه يخرج
  const side = () => {
    const a = firebase.apps.find(x => x.name === "admin-side") || firebase.initializeApp(cfg, "admin-side");
    a.auth().setPersistence(firebase.auth.Auth.Persistence.NONE); return a.auth();
  };
  const authErr = e => ({ "auth/email-already-in-use": "اسم الدخول ده مستخدم قبل كده", "auth/weak-password": "كلمة المرور لازم 6 حروف أو أرقام على الأقل", "auth/invalid-email": "اسم الدخول فيه حروف مش مسموحة", "auth/network-request-failed": "لا يوجد اتصال بالإنترنت", "auth/operation-not-allowed": "إنشاء الحسابات مقفول من Firebase" })[e.code] || e.message;
  return {
    mode: "firebase",
    async login(u, p) {
      let cred;
      try { cred = await auth.signInWithEmailAndPassword(toEmail(u), p); }
      catch (e) { throw new Error(e.code === "auth/network-request-failed" ? "لا يوجد اتصال بالإنترنت" : e.code === "auth/too-many-requests" ? "محاولات كثيرة، استنى شوية وجرب تاني" : "اسم المستخدم أو كلمة المرور غير صحيحة"); }
      try { return await profile(cred.user.uid); } catch (e) { await auth.signOut(); throw e; }
    },
    restore: () => new Promise(res => { const off = auth.onAuthStateChanged(async u => { off(); res(u ? await profile(u.uid).catch(() => null) : null); }); }),
    logout: () => auth.signOut(),
    // المديرين اللي المندوب ده مسموح له يبعتلهم (بيحددهم الأدمن)
    async managers(user) {
      const q = await db.collection("users").get();
      let l = q.docs.filter(d => d.data().active !== false && hasR(d.data(), "manager")).map(d => ({ id: d.id, name: d.data().name }));
      if (user && Array.isArray(user.managers)) l = l.filter(m => user.managers.includes(m.id));
      return l.sort((a, b) => a.name.localeCompare(b.name, "ar"));
    },
    async me(uid) { return profile(uid); },
    // ----- المهام -----
    watchTasks(field, uid, cb) { return db.collection("tasks").where(field, "==", uid).onSnapshot(s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => console.warn("tasks", e.code)); },
    async people() { const q = await db.collection("users").get(); return q.docs.map(d => ({ id: d.id, ...d.data() })).filter(u => u.active !== false && !hasR(u, "admin")); },
    async createTask(user, t) { const now = Date.now(); await db.collection("tasks").add({ ...t, fromId: user.id, fromName: user.name, status: "open", doneNote: "", doneAt: 0, seenAt: 0, reopenNote: "", createdAt: now, updatedAt: now }); },
    // مدير المبيعات والأدمن: آخر 300 مهمة لكل الناس (قراءة بس)
    watchAllTasks(cb) { return db.collection("tasks").orderBy("createdAt", "desc").limit(300).onSnapshot(s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => toast("تعذر تحميل المهام: " + e.code)); },
    async seenTask(id) { const now = Date.now(); await db.collection("tasks").doc(id).update({ seenAt: now, updatedAt: now }); },
    async doneTask(id, note) { const now = Date.now(); await db.collection("tasks").doc(id).update({ status: "done", doneNote: note || "", doneAt: now, updatedAt: now }); },
    async reopenTask(id, note) { await db.collection("tasks").doc(id).update({ status: "open", reopenNote: note, doneNote: "", doneAt: 0, seenAt: 0, updatedAt: Date.now() }); },
    async deleteTask(id) { await db.collection("tasks").doc(id).delete(); },
    // بيانات الدخول للتشييك في الخلفية (Android بس)
    session() { const u = auth.currentUser; return u ? { apiKey: cfg.apiKey, projectId: cfg.projectId, uid: u.uid, refreshToken: u.refreshToken } : null; },
    async flow() { const d = await db.collection("config").doc("flow").get(); return d.exists ? d.data() : null; },
    async saveFlow(stages, dispatchBy) { await db.collection("config").doc("flow").set(flowDoc(stages, dispatchBy)); },
    // ----- لوحة الأدمن -----
    async listUsers() {
      const [u, sc] = await Promise.all([db.collection("users").get(), db.collection("secrets").get()]);
      const sec = Object.fromEntries(sc.docs.map(d => [d.id, d.data()]));
      return u.docs.map(d => ({ id: d.id, ...d.data(), password: sec[d.id]?.password || "" }));
    },
    async createUser({ username, name, roles, password, managers, canTask }) {
      const email = toEmail(username); let cred;
      try { cred = await side().createUserWithEmailAndPassword(email, password); } catch (e) { throw new Error(authErr(e)); }
      const uid = cred.user.uid; await side().signOut();
      const b = db.batch();
      b.set(db.collection("users").doc(uid), { username, name, role: roles[0], roles, canTask: !!canTask, email, active: true, ...(roles.includes("rep") ? { managers: managers || [] } : {}) });
      b.set(db.collection("secrets").doc(uid), { email, password });
      await b.commit(); return uid;
    },
    async updateUser(uid, fields) { await db.collection("users").doc(uid).update(fields); },
    // تحديد المناديب اللي يبعتوا لمدير معيّن = تعديل قائمة المديرين عند كل مندوب
    async setManagerReps(managerId, repIds, allReps) {
      const b = db.batch(), F = firebase.firestore.FieldValue;
      allReps.forEach(r => b.update(db.collection("users").doc(r.id), { managers: repIds.includes(r.id) ? F.arrayUnion(managerId) : F.arrayRemove(managerId) }));
      await b.commit();
    },
    async setPassword(u, newPw) {
      if (!u.password) throw new Error("الباسورد القديم مش متسجل، مينفعش يتغير من هنا");
      try { const c = await side().signInWithEmailAndPassword(u.email, u.password); await c.user.updatePassword(newPw); await side().signOut(); }
      catch (e) { throw new Error(authErr(e)); }
      await db.collection("secrets").doc(u.id).set({ email: u.email, password: newPw });
    },
    async deleteUser(u) {
      try { const c = await side().signInWithEmailAndPassword(u.email, u.password); await c.user.delete(); }
      catch (e) { if (e.code !== "auth/user-not-found") throw new Error(authErr(e)); }
      const b = db.batch(); b.delete(db.collection("users").doc(u.id)); b.delete(db.collection("secrets").doc(u.id)); await b.commit();
    },
    // filters = {field: value} — كلها مساواة، فمش محتاجة indexes إضافية
    query(filters) { let q = db.collection("requests"); for (const [k, v] of Object.entries(filters)) q = q.where(k, "==", v); return q; },
    watch(filters, cb) { return this.query(filters).onSnapshot(s => cb(s.docs.map(d => ({ id: d.id, ...d.data() }))), e => toast("تعذر تحميل الطلبات: " + e.code)); },
    async fetch(filters) { const s = await this.query(filters).get(); return s.docs.map(d => ({ id: d.id, ...d.data() })); },
    async image(id) { const d = await db.collection("requestImages").doc(id).get(); return d.exists ? d.data().data : ""; },
    async receiptImage(id) { const d = await db.collection("receiptImages").doc(id).get(); return d.exists ? d.data().data : ""; },
    async receive(user, id, image, thumb, note) {
      const ref = db.collection("requests").doc(id), r = (await ref.get()).data(), now = Date.now();
      if (r.stage !== "receipt" || r.repId !== user.id) throw new Error("الطلب مش مستني استلامك");
      const b = db.batch();
      b.set(db.collection("receiptImages").doc(id), { data: image });
      b.update(ref, { stage: "approved", hasReceipt: true, receiptThumb: thumb || "", history: [...r.history, entry("receipt", "approve", user, note, now)], updatedAt: now });
      await b.commit();
    },
    async remove(ids, progress) {
      for (let i = 0; i < ids.length; i += 150) {
        const b = db.batch();
        ids.slice(i, i + 150).forEach(id => { b.delete(db.collection("requests").doc(id)); b.delete(db.collection("requestImages").doc(id)); b.delete(db.collection("receiptImages").doc(id)); });
        await b.commit(); progress && progress(Math.min(ids.length, i + 150));
      }
    },
    async create(user, { details, managerId, image, thumb }) {
      const m = (await this.managers(user)).find(x => x.id === managerId), ref = db.collection("requests").doc(), now = Date.now();
      const b = db.batch();
      b.set(ref, { repId: user.id, repName: user.name, managerId, managerName: m.name, details, hasImage: !!image, thumb: thumb || "", stage: "manager", history: [entry("rep", "send", user, "", now)], month: monthKey(now), createdAt: now, updatedAt: now });
      if (image) b.set(db.collection("requestImages").doc(ref.id), { data: image });
      await b.commit();
    },
    async act(user, id, action, note) {
      const ref = db.collection("requests").doc(id);
      const cfgRef = db.collection("config").doc("flow");
      await db.runTransaction(async tx => {
        const r = (await tx.get(ref)).data(), c = await tx.get(cfgRef), now = Date.now();
        const disp = (c.exists && c.data().dispatchBy) || "warehouse";
        if (r.stage === "warehouse" ? user.role !== disp : r.stage !== user.role) throw new Error("الطلب اتنقل لمرحلة تانية");
        const next = c.exists ? (c.data().next[r.stage] || NEXT[r.stage]) : NEXT[r.stage];
        if (!next) throw new Error("المرحلة دي اتشالت من ترتيب الموافقات");
        const upd = { history: [...r.history, entry(r.stage, action, user, note, now)], updatedAt: now };
        if (action === "approve") upd.stage = next; else { upd.stage = "rejected"; upd.rejectedStage = r.stage; }
        tx.update(ref, upd);
      });
    }
  };
}

// ---------- وضع تجريبي (لو مفيش إعدادات Firebase) ----------
function demoBackend() {
  const DEMO = [["mostafa", "مصطفى", "rep"], ["khaled", "خالد", "rep"], ["waleed", "وليد", "manager"], ["monier", "منير", "manager"], ["foda", "فودة", "manager"], ["accountant", "المحاسب", "accountant"], ["treasury", "الخزنة", "treasury"], ["salesmanager", "مدير المبيعات", "sales"], ["warehouse", "المخزن", "warehouse"]];
  const ls = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set: (k, v) => localStorage.setItem(k, JSON.stringify(v)) };
  const all = () => ls.get("bmc_demo_reqs", []), save = v => ls.set("bmc_demo_reqs", v);
  const listeners = new Set(), fire = () => listeners.forEach(f => f());
  return {
    mode: "demo",
    async login(u) { const a = DEMO.find(x => x[0] === u.trim().toLowerCase().split("@")[0]); if (!a) throw new Error("اسم المستخدم أو كلمة المرور غير صحيحة"); const me = { id: a[0], name: a[1], role: a[2], roles: [a[2]], canTask: a[2] !== "rep" }; ls.set("bmc_demo_me", me); return me; },
    async restore() { return ls.get("bmc_demo_me", null); },
    async logout() { localStorage.removeItem("bmc_demo_me"); },
    async managers() { return DEMO.filter(x => x[2] === "manager").map(x => ({ id: x[0], name: x[1] })); },
    async me() { return ls.get("bmc_demo_me", null); },
    watchTasks(field, uid, cb) { const f = () => cb(ls.get("bmc_demo_tasks", []).filter(t => t[field] === uid)); listeners.add(f); f(); return () => listeners.delete(f); },
    async people() { return DEMO.map(x => ({ id: x[0], name: x[1], role: x[2], roles: [x[2]] })); },
    async createTask(user, t) { const now = Date.now(); ls.set("bmc_demo_tasks", [{ id: "t" + now, ...t, fromId: user.id, fromName: user.name, status: "open", doneNote: "", doneAt: 0, seenAt: 0, reopenNote: "", createdAt: now, updatedAt: now }, ...ls.get("bmc_demo_tasks", [])]); fire(); },
    watchAllTasks(cb) { const f = () => cb(ls.get("bmc_demo_tasks", [])); listeners.add(f); f(); return () => listeners.delete(f); },
    async seenTask(id) { const l = ls.get("bmc_demo_tasks", []); l.find(x => x.id === id).seenAt = Date.now(); ls.set("bmc_demo_tasks", l); fire(); },
    async doneTask(id, note) { const l = ls.get("bmc_demo_tasks", []), t = l.find(x => x.id === id); Object.assign(t, { status: "done", doneNote: note, doneAt: Date.now() }); ls.set("bmc_demo_tasks", l); fire(); },
    async reopenTask(id, note) { const l = ls.get("bmc_demo_tasks", []), t = l.find(x => x.id === id); Object.assign(t, { status: "open", reopenNote: note, doneNote: "", doneAt: 0, seenAt: 0 }); ls.set("bmc_demo_tasks", l); fire(); },
    async deleteTask(id) { ls.set("bmc_demo_tasks", ls.get("bmc_demo_tasks", []).filter(x => x.id !== id)); fire(); },
    session() { return null; },
    async flow() { return ls.get("bmc_demo_flow", null); },
    async saveFlow(stages, dispatchBy) { ls.set("bmc_demo_flow", { stages, dispatchBy }); },
    match: (r, f) => Object.entries(f).every(([k, v]) => r[k] === v),
    watch(filters, cb) { const f = () => cb(all().filter(r => this.match(r, filters))); listeners.add(f); f(); return () => listeners.delete(f); },
    async fetch(filters) { return all().filter(r => this.match(r, filters)); },
    async image(id) { return ls.get("bmc_demo_img_" + id, ""); },
    async receiptImage(id) { return ls.get("bmc_demo_rc_" + id, ""); },
    async receive(user, id, image, thumb, note) { const s = all(), r = s.find(x => x.id === id); ls.set("bmc_demo_rc_" + id, image); r.history.push(entry("receipt", "approve", user, note, Date.now())); Object.assign(r, { stage: "approved", hasReceipt: true, receiptThumb: thumb }); save(s); fire(); },
    async remove(ids, progress) { const set = new Set(ids); ids.forEach(id => localStorage.removeItem("bmc_demo_img_" + id)); save(all().filter(r => !set.has(r.id))); fire(); progress && progress(ids.length); },
    async create(user, { details, managerId, image, thumb }) {
      const m = (await this.managers()).find(x => x.id === managerId), now = Date.now(), id = "r" + now;
      if (image) ls.set("bmc_demo_img_" + id, image);
      save([{ id, repId: user.id, repName: user.name, managerId, managerName: m.name, details, hasImage: !!image, thumb: thumb || "", stage: "manager", history: [entry("rep", "send", user, "", now)], month: monthKey(now), createdAt: now }, ...all()]); fire();
    },
    async act(user, id, action, note) {
      const s = all(), r = s.find(x => x.id === id), now = Date.now();
      r.history.push(entry(r.stage, action, user, note, now));
      if (action === "approve") r.stage = NEXT[r.stage]; else { r.rejectedStage = r.stage; r.stage = "rejected"; }
      save(s); fire();
    }
  };
}

const api = FIREBASE_CONFIG.apiKey ? firebaseBackend(FIREBASE_CONFIG) : demoBackend();

// ---------- الحالة ----------
const S = { tin: [], tout: [], tsubs: [], user: null, todo: [], list: [], month: monthKey(), route: { name: "home" }, tab: null, subs: [], draft: { details: "", managerId: "", image: "" } };
const findReq = id => S.todo.find(r => r.id === id) || S.list.find(r => r.id === id);
const monthSelect = () => `<div class="msel">${ic("clock", 16)}<select id="msel">${lastMonths().map(k => `<option value="${k}" ${k === S.month ? "selected" : ""}>${monthName(k)}</option>`).join("")}</select></div>`;
const myTurn = (u, r) => r.stage === "receipt" ? (u.role === "rep" && r.repId === u.id) : r.stage === "warehouse" ? u.role === DISPATCH_BY : (u.role === r.stage && FLOW.includes(r.stage) && (u.role !== "manager" || r.managerId === u.id));

// حالة كل خطوة في الخط الزمني
function steps(r) {
  const idx = s => STEPS.indexOf(s);
  const find = (stage, action) => (r.history || []).find(h => h.stage === stage && h.action === action);
  const cur = r.stage === "approved" ? idx("result") : r.stage === "rejected" ? idx(r.rejectedStage) : idx(r.stage);
  return STEPS.map((key, i) => {
    const base = { key, label: STEP_LABEL[key], short: STEP_SHORT[key] };
    if (key === "rep") return { ...base, st: "done", text: "أرسل الطلب", time: r.history?.[0]?.ts, by: r.repName };
    if (key === "result") {
      if (r.stage === "approved") return { ...base, st: "done", text: "عملية كاملة ناجحة ✅", time: (find("receipt", "approve") || r.history[r.history.length - 1])?.ts };
      if (r.stage === "rejected") return { ...base, st: "rejected", text: "رُفض ورجع للمندوب", time: find(r.rejectedStage, "reject")?.ts };
      return { ...base, st: "pending", text: "لسه مخلصتش" };
    }
    const ok = find(key, "approve"), no = find(key, "reject");
    const doneTxt = key === "warehouse" ? "اتصرف" : key === "receipt" ? "استلم ورفع الإيصال" : "وافق";
    if (i < cur && !ok && (key === "warehouse" || key === "receipt")) return { ...base, st: "done", text: "مكانتش موجودة وقت الطلب ده" };
    if (i < cur) return { ...base, st: "done", text: doneTxt, time: ok?.ts, by: ok?.by, note: ok?.note };
    if (i === cur && r.stage === "rejected") return { ...base, st: "rejected", text: "رفض الطلب", time: no?.ts, by: no?.by, note: no?.note };
    if (i === cur) return { ...base, st: "current", text: key === "warehouse" ? "بانتظار الصرف" : key === "receipt" ? "بانتظار استلام المندوب" : "بانتظار الموافقة", by: key === "manager" ? r.managerName : key === "receipt" ? r.repName : undefined };
    return { ...base, st: "pending", text: "لم يصل بعد" };
  });
}
const badge = r => { const [t, c] = BADGE[r.stage] || ["بانتظار مرحلة اتشالت", "amber"]; return `<span class="badge ${c}">${ic(r.stage === "approved" ? "circle-check" : r.stage === "rejected" ? "x" : "clock", 14)}${t}</span>`; };
function miniTrack(r) {
  const s = steps(r), last = s.length - 1;
  return `<div class="mini">${s.map((x, i) => `<div class="mn ${x.st}"><div class="dot">${x.st === "done" ? ic("check", 12) : x.st === "rejected" ? ic("x", 12) : x.st === "current" ? '<i class="pulse"></i>' : ""}</div>${i < last ? `<div class="seg ${s[i + 1].st !== "pending" && x.st === "done" ? "done" : ""}"></div>` : ""}</div>`).join("")}</div>
  <div class="mini-l">${s.map(x => `<span class="${x.st}">${x.short}</span>`).join("")}</div>`;
}
const header = (title, sub, left) => `<header class="hdr"><div class="hdr-row">${left || "<div></div>"}<div class="hdr-t"><div class="sub">${sub || ""}</div><div class="ttl">${title}</div></div></div></header>`;
const backBtn = () => `<button class="pill icon" id="bk">${ic("chevron-right", 22)}</button>`;
const SITE = "https://birdsmedcompany.com";
const siteLink = () => `<a class="sitelink" href="${SITE}" target="_blank" rel="noopener">${ic("plug", 14)} <span dir="ltr">birdsmedcompany.com</span></a>`;
const empty = (t, s) => `<div class="empty"><div class="eb">${ic("inbox", 34)}</div><b>${t}</b><span>${s}</span></div>`;

// ---------- الشاشات ----------
function loginView() {
  return `<div class="login">
    <div class="login-hero"><img src="brand.jpg" alt="Birds Med Company"></div>
    <div class="login-top"><p>نظام اعتماد طلبات المبيعات والمهام</p></div>
    <form class="login-card" id="lf" autocomplete="off">
      <label>اسم المستخدم أو الإيميل</label><div class="field">${ic("user-round", 18)}<input id="u" autocapitalize="none" autocomplete="username" placeholder="مثال: mostafa" dir="ltr"></div>
      <label>كلمة المرور</label><div class="field">${ic("shield-check", 18)}<input id="p" type="password" autocomplete="current-password" placeholder="••••••" dir="ltr"></div>
      <div class="err" id="err"></div>
      <button class="btn primary" id="lb" type="submit">تسجيل الدخول</button>
      <div class="mode">${api.mode === "demo" ? `<span class="chip">${ic("refresh-cw", 14)} وضع تجريبي (بدون Firebase)</span>` : `<span class="chip ok">${ic("plug", 14)} متصل بالسيرفر</span>`}</div>
    </form>
    ${siteLink()}
    ${api.mode === "demo" ? '<div class="hint"><b>وضع تجريبي</b> – أي باسورد<br><span dir="ltr">mostafa · khaled · waleed · monier · foda · accountant · treasury · salesmanager</span></div>' : ""}
  </div>`;
}

function card(r) {
  const u = S.user, cls = r.stage === "approved" ? "ok" : r.stage === "rejected" ? "bad" : "";
  const who = u.role === "rep" ? `إلى: ${esc(r.managerName)}` : `من: ${esc(r.repName)}`;
  const foot = r.stage === "approved" ? `<div class="nextl g">${ic("circle-check", 14)} عملية كاملة ناجحة – اتصرف واتستلم</div>`
    : r.stage === "rejected" ? `<div class="nextl r">${ic("x", 14)} ${esc(r.history[r.history.length - 1].note || "تم الرفض")}</div>`
    : `<div class="nextl">${ic("clock", 14)} ${WAIT_TEXT[r.stage] ? WAIT_TEXT[r.stage](r) : "المرحلة دي اتشالت – كلم مدير النظام"}</div>`;
  return `<article class="card ${cls}" data-id="${r.id}"><div class="ct">${r.thumb ? `<div class="thumb" style="background-image:url('${r.thumb}')"></div>` : `<div class="thumb noimg">${ic("file-text", 26)}</div>`}<div class="cm">${badge(r)}<div class="cd">${esc(r.details)}</div><div class="cmeta">${who} · ${ago(r.createdAt)}</div></div></div>${miniTrack(r)}${foot}${myTurn(u, r) ? `<div class="cta">${ic("clipboard-check", 16)} ${r.stage === "receipt" ? "استلمت؟ ارفع صورة الإيصال" : r.stage === "warehouse" ? "صرف الطلب" : "مراجعة واتخاذ قرار"}</div>` : ""}</article>`;
}

function homeView() {
  const u = S.user, byDate = a => a.slice().sort((x, y) => y.createdAt - x.createdAt);
  const left = `<div style="display:flex;gap:6px">${RL(u).length > 1 ? `<button class="pill sw" id="sw">${ic("refresh-cw", 15)} ${esc(ROLES[u.role] || u.role)}</button>` : ""}${tasksPill()}<button class="pill icon" id="lo" title="خروج">${ic("log-out", 18)}</button></div>`;
  if (u.role === "rep") {
    const all = byDate(S.list), tab = S.tab || "all", open = all.filter(r => !["approved", "rejected"].includes(r.stage)), done = all.filter(r => r.stage === "approved"), rej = all.filter(r => r.stage === "rejected");
    const list = { all, open, done, rej }[tab];
    return `${header(`أهلاً ${esc(u.name)}`, ROLES[u.role], left)}
    <div class="stats"><div class="st"><b>${open.length}</b><span>جارية</span></div><div class="st g"><b>${done.length}</b><span>معتمدة</span></div><div class="st r"><b>${rej.length}</b><span>مرفوضة</span></div></div>
    ${monthSelect()}
    <div class="tabs">${[["all", "الكل"], ["open", "جارية"], ["done", "معتمدة"], ["rej", "مرفوضة"]].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <main class="list">${list.length ? list.map(card).join("") : empty("لا توجد طلبات هنا", "اضغط على زر + لإنشاء طلب جديد")}${siteLink()}</main>
    <button class="fab" id="nr">${ic("plus", 26)}</button>`;
  }
  const tab = S.tab || "todo", todo = byDate(S.todo);
  const hist = byDate(S.list.filter(r => !myTurn(u, r) && r.history.some(h => h.role === u.role && (u.role !== "manager" || h.uid === u.id))));
  const list = tab === "todo" ? todo : tab === "hist" ? hist : byDate(S.list);
  const tabs = [["todo", `بانتظاري (${todo.length})`], ["hist", "تعاملت معها"]];
  if (u.role !== "manager") tabs.push(["all", "كل الطلبات"]);
  return `${header(`أهلاً ${esc(u.name)}`, ROLES[u.role], left)}
  <div class="stats two"><div class="st a"><b>${todo.length}</b><span>بانتظار قرارك</span></div><div class="st g"><b>${tab === "todo" ? "–" : hist.length}</b><span>تعاملت معها${tab === "todo" ? "" : " هذا الشهر"}</span></div></div>
  <div class="tabs">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("")}</div>
  ${tab === "todo" ? "" : monthSelect()}
  <main class="list">${list.length ? list.map(card).join("") : empty(tab === "todo" ? "لا توجد طلبات بانتظارك" : "لا يوجد شيء في الشهر ده", "الطلبات هتظهر هنا أول ما توصلك")}${siteLink()}</main>`;
}

// ---------- تقرير الشهر: تنزيل Excel + الصور، وبعدها مسح الشهر من السيرفر ----------
function reportView() {
  const R = S.report || {}, purge = S.reportMode === "purge";
  const rows = R.rows, done = rows ? rows.filter(r => ["approved", "rejected"].includes(r.stage)) : [];
  const st = rows ? { all: rows.length, ok: rows.filter(r => r.stage === "approved").length, no: rows.filter(r => r.stage === "rejected").length } : null;
  const stats = st ? (purge
    ? `<div class="stats"><div class="st r"><b>${done.length}</b><span>هيتمسحوا</span></div><div class="st a"><b>${st.all - done.length}</b><span>لسه بيمشوا (هيفضلوا)</span></div><div class="st"><b>${st.all}</b><span>الكل</span></div></div>`
    : `<div class="stats"><div class="st g"><b>${st.ok}</b><span>كاملة</span></div><div class="st r"><b>${st.no}</b><span>مرفوضة</span></div><div class="st a"><b>${st.all - done.length}</b><span>لسه بتمشي (مش هتنزل)</span></div></div>`) : `<div class="gray">جاري العد...</div>`;
  return `${header(purge ? "مسح البيانات القديمة" : "تنزيل البيانات", purge ? "تفريغ Firebase" : "Excel + الصور", backBtn())}
  <main class="form">
    <label>الشهر</label>${monthSelect()}
    ${stats}
    ${purge
      ? `<section class="box danger"><p class="gray">بيمسح الطلبات الكاملة والمرفوضة في ${monthName(S.month)} وصورها من Firebase نهائيًا. اللي لسه بتمشي مش بتتمسح. <b>اتأكد إنك نزّلت البيانات الأول</b> لو محتاجها.</p>
         <button class="btn reject wide" id="del" ${done.length ? "" : "disabled"}>${ic("x", 18)} مسح ${done.length} طلب نهائيًا</button></section>`
      : `<section class="box"><p class="gray">بينزّل الطلبات اللي خلصت بس (كاملة أو مرفوضة). اللي لسه بتمشي بتفضل في Firebase. بيتحفظوا في: <span dir="ltr">Download/BMC/${S.month}</span></p>
         <button class="btn primary wide" id="exp" ${done.length ? "" : "disabled"}>${ic("file-text", 18)} تنزيل ${done.length} طلب (Excel + الصور)</button></section>`}
    <div class="gray" id="rmsg">${R.msg || ""}</div>
  </main>`;
}
const csvCell = v => '"' + String(v ?? "").replace(/"/g, '""').replace(/\r?\n/g, " ") + '"';
function buildCsv(rows) {
  const by = (r, st, a) => (r.history || []).find(h => h.stage === st && h.action === a);
  const head = ["رقم الطلب", "التاريخ", "المندوب", "المدير المباشر", "التفاصيل", "الحالة", "رُفض عند", "سبب الرفض",
    ...FLOW.flatMap(f => [STEP_LABEL[f], "وقت " + STEP_LABEL[f]]), "صورة الفاتورة", "صورة الإيصال"];
  const lines = rows.map(r => {
    const rej = r.stage === "rejected" ? by(r, r.rejectedStage, "reject") : null;
    return [r.id.slice(-5).toUpperCase(), fmt(r.createdAt), r.repName, r.managerName, r.details, (BADGE[r.stage] || [r.stage])[0],
      rej ? STEP_LABEL[r.rejectedStage] : "", rej ? rej.note : "",
      ...FLOW.flatMap(f => { const h = by(r, f, "approve"); return [h ? h.by + (h.note ? " – " + h.note : "") : "", h ? fmt(h.ts) : ""]; }),
      r.hasImage ? r.id.slice(-5).toUpperCase() + ".jpg" : "", r.hasReceipt ? r.id.slice(-5).toUpperCase() + "-receipt.jpg" : ""].map(csvCell).join(",");
  });
  return "﻿" + [head.map(csvCell).join(","), ...lines].join("\r\n");
}
// ---------- الإشعارات (مجانية) ----------
// بنقارن العناصر اللي محتاجة انتباه بآخر مرة، وأي جديد يطلع له إشعار.
// على الموبايل نفس القائمة بيستخدمها التشييك في الخلفية (كل ربع ساعة) فمفيش إشعار يتكرر.
function checkNew(cat, ids) {
  if (window.Android && Android.checkNew) { try { return JSON.parse(Android.checkNew(cat, JSON.stringify(ids))); } catch { return []; } }
  const k = "bmc_seen_" + (S.user ? S.user.id : "") + "_" + cat; let old = null;
  try { old = JSON.parse(localStorage.getItem(k)); } catch {}
  try { localStorage.setItem(k, JSON.stringify(ids)); } catch {}
  return old ? ids.filter(i => !old.includes(i)) : [];
}
function notify(title, body) {
  if (window.Android && Android.notify) { try { Android.notify(title, body); } catch {} return; }
  try { if ("Notification" in window && Notification.permission === "granted") new Notification(title, { body, icon: "icon-192.png" }); } catch {}
}
function attention(cat, items, title, body) {
  const fresh = checkNew(cat, items.map(x => x.id));
  if (!fresh.length) return;
  const f = items.filter(x => fresh.includes(x.id));
  if (f.length > 2) notify(title(f[0]), `${f.length} عناصر جديدة`); else f.forEach(x => notify(title(x), body(x)));
  if (document.visibilityState === "visible") toast(title(f[0]));
}
function startSession() {
  const ses = api.session && api.session();
  if (ses && window.Android && Android.setSession) { try { Android.setSession(JSON.stringify(ses)); } catch {} }
}
function endSession() { if (window.Android && Android.clearSession) { try { Android.clearSession(); } catch {} } }

// حفظ ملف: جوه التطبيق عن طريق Android، وفي المتصفح تنزيل عادي
function saveFile(dir, name, mime, base64) {
  if (window.Android && Android.saveFile) return Android.saveFile(dir, name, mime, base64);
  const a = document.createElement("a"); a.href = `data:${mime};base64,${base64}`; a.download = name; a.click(); return true;
}
const utf8b64 = t => { const b = new TextEncoder().encode(t); let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); };

// ================= لوحة مدير النظام =================
const genPw = () => "Bmc" + Array.from(crypto.getRandomValues(new Uint32Array(5)), v => "23456789"[v % 8]).join("");
async function loadUsers() {
  try { S.users = await api.listUsers(); } catch (e) { S.users = []; toast("تعذر تحميل الحسابات: " + (e.code || e.message)); }
  if (S.user && S.user.role === "admin" && ["home", "user"].includes(S.route.name)) render();
}
const roleBadge = r => `<span class="badge ${r === "rep" ? "blue" : r === "manager" ? "amber" : r === "admin" ? "red" : "green"}">${ROLES[r] || r}</span>`;
function adminView() {
  const tab = S.tab || "users", left = `<div style="display:flex;gap:6px">${tasksPill()}<button class="pill icon" id="lo" title="خروج">${ic("log-out", 18)}</button></div>`;
  const tabs = `<div class="tabs">${[["users", "الحسابات"], ["flow", "المراحل"], ["orders", "الطلبات"], ["data", "البيانات"]].map(([k, l]) => `<button data-tab="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
  const users = S.users || null;
  const count = r => (users || []).filter(u => hasR(u, r) && u.active !== false).length;
  const head = `${header("لوحة التحكم", ROLES.admin, left)}
  <div class="stats"><div class="st"><b>${count("rep")}</b><span>مناديب</span></div><div class="st a"><b>${count("manager")}</b><span>مديرين</span></div><div class="st g"><b>${(users || []).filter(u => u.active !== false && !hasR(u, "admin")).length}</b><span>كل الحسابات</span></div></div>${tabs}`;
  if (tab === "orders") {
    const all = S.list.slice().sort((a, b) => b.createdAt - a.createdAt);
    return head + monthSelect() + `<main class="list">${all.length ? all.map(card).join("") : empty("لا توجد طلبات في الشهر ده", "")}</main>`;
  }
  if (tab === "flow") {
    const cnt = k => (users || []).filter(u => hasR(u, k) && u.active !== false).length;
    const addBtn = i => `<button class="addstep" data-add="${i}">${ic("plus", 16)} إضافة مرحلة هنا</button>`;
    const row = (x, i) => `<div class="step"><span class="sn">${i + 1}</span><div class="si"><b>${esc(x.label)}</b><span>${x.key === "manager" ? "كل مندوب ومديره (ثابتة)" : cnt(x.key) + " موظف"}</span></div>
      ${x.key === "manager" ? "" : `<div class="sa"><button data-up="${i}" ${i <= 1 ? "disabled" : ""}>▲</button><button data-down="${i}" ${i === FLOW_STAGES.length - 1 ? "disabled" : ""}>▼</button><button data-ren="${i}">${ic("settings", 15)}</button><button data-rm="${i}" class="rm">${ic("x", 15)}</button></div>`}</div>`;
    return head + `<main class="list"><section class="box flow">
      <p class="gray">الطلب بيمشي بالترتيب ده. تقدر تضيف مرحلة بين أي اتنين، تغيّر اسمها، تحركها، أو تشيلها.</p>
      <div class="step fixed"><span class="sn">${ic("user-round", 14)}</span><div class="si"><b>المندوب</b><span>بيبعت الطلب</span></div></div>
      ${FLOW_STAGES.map((x, i) => (i ? addBtn(i) : "") + row(x, i)).join("")}
      ${addBtn(FLOW_STAGES.length)}
      <div class="step fixed"><span class="sn">${FLOW_STAGES.length + 1}</span><div class="si"><b>إذن صرف – المخزن يصرف للمندوب</b><span>اللي بيصرف: <select id="dispby">${[...FLOW_STAGES.filter(x => x.key !== "manager").map(x => [x.key, x.label]), ["warehouse", "وظيفة منفصلة: إذن الصرف"]].map(([k, l]) => `<option value="${k}" ${k === DISPATCH_BY ? "selected" : ""}>${esc(l)}</option>`).join("")}</select> · ${cnt(DISPATCH_BY)} موظف</span></div></div>
      <div class="step fixed"><span class="sn">${FLOW_STAGES.length + 2}</span><div class="si"><b>المندوب يستلم</b><span>يرفع صورة الإيصال (ثابتة)</span></div></div>
      <div class="step fixed done"><span class="sn">${ic("check", 14)}</span><div class="si"><b>عملية كاملة ناجحة</b><span>بعد الاستلام</span></div></div>
    </section><p class="gray" style="font-size:12px;padding:0 6px">بعد ما تضيف مرحلة، روح "الحسابات" واعمل حساب بالوظيفة الجديدة أو غيّر وظيفة حد. ولازم يبقى فيه موظف بوظيفة "المخزن".</p></main>`;
  }
  if (tab === "data") {
    return head + `<main class="list">
      <section class="box"><h3>${ic("file-text", 18)} تنزيل البيانات</h3><p class="gray">Excel فيه كل طلبات الشهر والموافقات، وكل صورة فاتورة في ملف لوحدها.</p><button class="btn primary wide" id="goexp">تنزيل بيانات شهر</button></section>
      <section class="box"><h3>${ic("x", 18)} مسح البيانات القديمة</h3><p class="gray">يمسح الطلبات الخلصانة (معتمدة أو مرفوضة) لشهر معيّن من Firebase علشان المساحة.</p><button class="btn reject wide" id="godel">مسح بيانات شهر</button></section>
      <section class="box"><h3>${ic("user-round", 18)} جدول الحسابات</h3><p class="gray">ملف Excel فيه كل الأسماء والوظائف والإيميلات والباسوردات.</p><button class="btn primary wide" id="expu" ${users ? "" : "disabled"}>تنزيل جدول الحسابات</button></section>
    </main>`;
  }
  const f = S.roleFilter || "all";
  const list = users === null ? null : users.filter(u => !hasR(u, "admin") && (f === "all" || (f === "off" ? u.active === false : hasR(u, f))))
    .sort((a, b) => JOB_ROLES.indexOf(RL(a)[0]) - JOB_ROLES.indexOf(RL(b)[0]) || a.name.localeCompare(b.name, "ar"));
  const name = id => (users || []).find(u => u.id === id)?.name;
  const chips = `<div class="chips">${[["all", "الكل"], ...JOB_ROLES.map(r => [r, ROLES[r]]), ["off", "موقوف"]].map(([k, l]) => `<button data-rf="${k}" class="${f === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
  return head + chips + `<main class="list">${list === null ? '<div class="gray" style="text-align:center">جاري التحميل...</div>' : list.length ? list.map(u => `<article class="card ucard ${u.active === false ? "off" : ""}" data-uid="${u.id}">
      <div class="urow"><span class="av">${esc((u.name || "?")[0])}</span><div class="ui"><b>${esc(u.name)}</b><span dir="ltr">${esc(u.username || "")}@${EMAIL_DOMAIN}</span></div><div class="ubadges">${RL(u).map(roleBadge).join("")}</div></div>
      ${hasR(u, "rep") ? `<div class="ulinks">${ic("send", 13)} يبعت لـ: ${(u.managers || []).map(name).filter(Boolean).map(esc).join("، ") || "<b style='color:#dc2626'>محدش – مش هيقدر يبعت</b>"}</div>` : ""}
      ${u.canTask ? `<div class="ulinks">${ic("clipboard-check", 13)} يقدر يطلب مهام</div>` : ""}
      ${hasR(u, "manager") ? `<div class="ulinks">${ic("inbox", 13)} بيستلم من: ${(users || []).filter(r => hasR(r, "rep") && (r.managers || []).includes(u.id)).map(r => esc(r.name)).join("، ") || "محدش"}</div>` : ""}
      ${u.active === false ? `<div class="nextl r">${ic("x", 14)} موقوف</div>` : ""}</article>`).join("") : empty("مفيش حسابات هنا", "")}</main>
    <button class="fab" id="nu">${ic("plus", 26)}</button>`;
}

function userView() {
  const isNew = !S.route.id, users = S.users || [];
  const u = isNew ? (S.udraft ||= { name: "", username: "", roles: ["rep"], canTask: false, password: genPw(), managers: users.filter(x => hasR(x, "manager") && x.active !== false).map(x => x.id) }) : users.find(x => x.id === S.route.id);
  if (!u) return header("الحساب", "", backBtn()) + empty("الحساب غير موجود", "");
  const d = S.udraft ||= { ...u, roles: [...RL(u)], canTask: !!u.canTask, managers: [...(u.managers || [])], reps: users.filter(r => hasR(r, "rep") && (r.managers || []).includes(u.id)).map(r => r.id) };
  const mgrs = users.filter(x => hasR(x, "manager") && x.active !== false && x.id !== u.id), reps = users.filter(x => hasR(x, "rep") && x.active !== false && x.id !== u.id);
  const box = (list, sel, key) => `<div class="mgrs">${list.map(x => `<button class="mg ${sel.includes(x.id) ? "on" : ""}" data-${key}="${x.id}"><span class="av">${esc(x.name[0])}</span><b>${esc(x.name)}</b><i>${ic("check", 16)}</i></button>`).join("") || '<div class="gray">مفيش حد</div>'}</div>`;
  return `${header(isNew ? "حساب جديد" : esc(u.name), isNew ? "إضافة موظف" : RL(u).map(r => ROLES[r] || r).join(" + "), backBtn())}
  <main class="form">
    <label>الاسم (اللي هيظهر في الأبلكيشن)</label><input class="tin" id="un" value="${esc(d.name)}" placeholder="مثال: أحمد سامي">
    <label>اسم الدخول (إنجليزي)</label>${isNew ? `<div class="field">${ic("user-round", 18)}<input id="uu" dir="ltr" autocapitalize="none" value="${esc(d.username)}" placeholder="ahmed"><span dir="ltr" class="gray">@${EMAIL_DOMAIN}</span></div>` : `<div class="tin ro" dir="ltr">${esc(u.username)}@${EMAIL_DOMAIN}</div>`}
    <label>الوظيفة <span class="gray">(تقدر تختار أكتر من وظيفة لنفس الشخص)</span></label><div class="chips wrap">${JOB_ROLES.map(r => `<button data-role="${r}" class="${d.roles.includes(r) ? "on" : ""}">${d.roles.includes(r) ? "✓ " : ""}${ROLES[r]}</button>`).join("")}</div>
    ${d.roles.length > 1 ? `<div class="gray" style="font-size:12px">هيظهرله زرار يقلب بيه بين الوظايف دي.</div>` : ""}
    <label>المهام</label><div class="chips wrap"><button id="ct" class="${d.canTask ? "on" : ""}">${d.canTask ? "✓ يقدر يطلب مهام من الموظفين" : "مش بيطلب مهام (بيستلم بس)"}</button></div>
    <label>كلمة المرور</label><div class="field">${ic("shield-check", 18)}<input id="up" dir="ltr" value="${esc(isNew ? d.password : (d.newPw ?? u.password ?? ""))}" placeholder="6 حروف أو أكتر"><button class="link" id="gp" type="button">${ic("refresh-cw", 15)}</button></div>
    ${isNew ? "" : '<div class="gray" style="font-size:12px">غيّرها واضغط حفظ علشان الباسورد يتغير.</div>'}
    ${d.roles.includes("rep") ? `<label>يقدر يبعت الطلبات لـ (المديرين)</label>${box(mgrs, d.managers, "pm")}` : ""}
    ${d.roles.includes("manager") && !isNew ? `<label>المناديب اللي يبعتوله</label>${box(reps, d.reps, "pr")}` : ""}
    ${d.roles.includes("manager") && isNew ? '<div class="gray">بعد الحفظ افتح الحساب وحدد المناديب اللي يبعتوله.</div>' : ""}
    ${isNew ? "" : `<section class="box danger"><h3>إيقاف أو حذف</h3>
      <button class="btn ghost wide" id="tg">${u.active === false ? ic("check", 18) + " تفعيل الحساب تاني" : ic("x", 18) + " إيقاف الحساب (مش هيقدر يدخل)"}</button>
      <button class="btn reject wide" id="del">${ic("x", 18)} حذف الحساب نهائيًا</button>
      <p class="gray" style="font-size:12px">الإيقاف بيمنعه يدخل وتقدر ترجّعه. الحذف بيمسح الحساب خالص، وطلباته القديمة بتفضل.</p></section>`}
  </main>
  <div class="bar"><button class="btn primary wide" id="us">${ic("check", 18)} ${isNew ? "إنشاء الحساب" : "حفظ التعديلات"}</button></div>`;
}

function bindAdmin() {
  $("#lo").onclick = logoutAll;
  const tk = $("#tk"); if (tk) tk.onclick = () => { S.ttab = null; go({ name: "tasks" }); };
  document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; listen(); render(); });
  document.querySelectorAll("[data-rf]").forEach(b => b.onclick = () => { S.roleFilter = b.dataset.rf; render(); });
  const ms = $("#msel"); if (ms) ms.onchange = () => { S.month = ms.value; listen(); render(); };
  document.querySelectorAll(".card[data-id]").forEach(c => c.onclick = () => go({ name: "detail", id: c.dataset.id }));
  document.querySelectorAll(".card[data-uid]").forEach(c => c.onclick = () => { S.udraft = null; go({ name: "user", id: c.dataset.uid }); });
  const nu = $("#nu"); if (nu) nu.onclick = () => { S.udraft = null; go({ name: "user" }); };
  const openRep = mode => { S.reportMode = mode; S.report = null; S.month = monthKey(); go({ name: "report" }); loadReport(); };
  const ge = $("#goexp"); if (ge) ge.onclick = () => openRep("export");
  const gd = $("#godel"); if (gd) gd.onclick = () => openRep("purge");
  // ----- المراحل -----
  const saveFlow = async (stages, okMsg, disp) => {
    try { const d = disp || DISPATCH_BY; await api.saveFlow(stages, d); applyFlow(stages, d); toast(okMsg); render(); } catch (e) { toast("تعذر الحفظ: " + (e.code || e.message)); }
  };
  const askName = (title, value, cb) => {
    const el = document.createElement("div"); el.className = "sheet-bg";
    el.innerHTML = `<div class="sheet"><div class="grab"></div><h3>${title}</h3><p class="gray">اسم الوظيفة زي ما هيظهر في الأبلكيشن (مثال: المراجع، مدير الفرع).</p><input class="tin" id="nm" value="${esc(value)}"><div class="sbtns"><button class="btn ghost" id="sc">إلغاء</button><button class="btn primary" id="sk">حفظ</button></div></div>`;
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add("on")); setTimeout(() => $("#nm", el).focus(), 300);
    const close = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 250); };
    $("#sc", el).onclick = close;
    $("#sk", el).onclick = () => { const v = $("#nm", el).value.trim(); if (v.length < 2) return toast("اكتب الاسم"); if (FLOW_STAGES.some(x => x.label === v && x.label !== value)) return toast("الاسم ده موجود"); close(); cb(v); };
  };
  document.querySelectorAll("[data-add]").forEach(b => b.onclick = () => askName("مرحلة جديدة", "", v => {
    const st = FLOW_STAGES.slice(); st.splice(+b.dataset.add, 0, { key: "s" + Date.now().toString(36), label: v });
    saveFlow(st, "اتضافت المرحلة ✅");
  }));
  document.querySelectorAll("[data-ren]").forEach(b => b.onclick = () => { const i = +b.dataset.ren; askName("تغيير الاسم", FLOW_STAGES[i].label, v => { const st = FLOW_STAGES.slice(); st[i] = { ...st[i], label: v }; saveFlow(st, "اتغيّر الاسم"); }); });
  const db = $("#dispby"); if (db) db.onchange = () => saveFlow(FLOW_STAGES.slice(), "اتحدد مين بيصرف", db.value);
  const move = (i, d) => { const st = FLOW_STAGES.slice(); [st[i], st[i + d]] = [st[i + d], st[i]]; saveFlow(st, "اتغيّر الترتيب"); };
  document.querySelectorAll("[data-up]").forEach(b => b.onclick = () => move(+b.dataset.up, -1));
  document.querySelectorAll("[data-down]").forEach(b => b.onclick = () => move(+b.dataset.down, 1));
  document.querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => {
    const i = +b.dataset.rm, x = FLOW_STAGES[i];
    if (x.key === DISPATCH_BY) return toast("الوظيفة دي هي اللي بتصرف. غيّر \"اللي بيصرف\" الأول.");
    const people = (S.users || []).filter(u => hasR(u, x.key));
    if (people.length) return toast(`فيه ${people.length} موظف بالوظيفة دي. غيّر وظيفتهم أو احذفهم الأول.`);
    let waiting = [];
    try { waiting = await api.fetch({ stage: x.key }); } catch (e) { return toast("تعذر التأكد: " + (e.code || e.message)); }
    if (waiting.length) return toast(`فيه ${waiting.length} طلب واقف عند "${x.label}". لازم يخلصوا الأول.`);
    if (!confirm(`تشيل مرحلة "${x.label}" من ترتيب الموافقات؟`)) return;
    saveFlow(FLOW_STAGES.filter((_, k) => k !== i), "اتشالت المرحلة");
  });
  const ex = $("#expu"); if (ex) ex.onclick = () => {
    const rows = S.users.filter(u => !hasR(u, "admin")).sort((a, b) => JOB_ROLES.indexOf(RL(a)[0]) - JOB_ROLES.indexOf(RL(b)[0]));
    const name = id => S.users.find(u => u.id === id)?.name || "";
    const csv = "﻿" + [["الاسم", "الوظيفة", "الإيميل", "اسم الدخول", "الباسورد", "الحالة", "يبعت لـ"].map(csvCell).join(","),
      ...rows.map(u => [u.name, RL(u).map(r => ROLES[r] || r).join(" + "), u.email, u.username, u.password, u.active === false ? "موقوف" : "شغال", (u.managers || []).map(name).join(" / ")].map(csvCell).join(","))].join("\r\n");
    toast(saveFile("BMC", "BMC accounts " + monthKey() + ".csv", "text/csv", utf8b64(csv)) ? "اتحفظ في Download/BMC" : "تعذر الحفظ");
  };
}

function bindUser() {
  const isNew = !S.route.id, d = S.udraft, u = isNew ? d : S.users.find(x => x.id === S.route.id);
  const back = () => { S.udraft = null; go({ name: "home" }); };
  $("#bk").onclick = back;
  if (!u) return;
  $("#un").oninput = e => d.name = e.target.value;
  const uu = $("#uu"); if (uu) uu.oninput = e => d.username = e.target.value.trim().toLowerCase();
  $("#up").oninput = e => { if (isNew) d.password = e.target.value; else d.newPw = e.target.value; };
  $("#gp").onclick = () => { const p = genPw(); if (isNew) d.password = p; else d.newPw = p; render(); };
  document.querySelectorAll("[data-role]").forEach(b => b.onclick = () => {
    const r = b.dataset.role, i = d.roles.indexOf(r);
    if (i < 0) d.roles.push(r); else if (d.roles.length > 1) d.roles.splice(i, 1); else return toast("لازم وظيفة واحدة على الأقل");
    d.roles.sort((a, b) => JOB_ROLES.indexOf(a) - JOB_ROLES.indexOf(b)); render();
  });
  $("#ct").onclick = () => { d.canTask = !d.canTask; render(); };
  const tog = (arr, id) => { const i = arr.indexOf(id); i < 0 ? arr.push(id) : arr.splice(i, 1); render(); };
  document.querySelectorAll("[data-pm]").forEach(b => b.onclick = () => tog(d.managers, b.dataset.pm));
  document.querySelectorAll("[data-pr]").forEach(b => b.onclick = () => tog(d.reps, b.dataset.pr));
  $("#us").onclick = async () => {
    const b = $("#us");
    if (!d.name.trim()) return toast("اكتب الاسم");
    if (isNew && !/^[a-z0-9._-]{3,30}$/.test(d.username)) return toast("اسم الدخول: حروف إنجليزي صغيرة وأرقام بس (3 حروف على الأقل)");
    const pw = isNew ? d.password : (d.newPw ?? u.password);
    if (!pw || pw.length < 6) return toast("كلمة المرور لازم 6 على الأقل");
    if (d.roles.includes("rep") && !d.managers.length && !confirm("المندوب ده مش محدد له أي مدير، فمش هيقدر يبعت طلبات. تكمل؟")) return;
    b.disabled = true; b.textContent = "جاري الحفظ...";
    try {
      if (isNew) {
        await api.createUser({ username: d.username, name: d.name.trim(), roles: d.roles, canTask: d.canTask, password: pw, managers: d.managers });
        toast("تم إنشاء الحساب ✅");
      } else {
        const f = { name: d.name.trim(), role: d.roles[0], roles: d.roles, canTask: !!d.canTask };
        if (d.roles.includes("rep")) f.managers = d.managers;
        await api.updateUser(u.id, f);
        if (d.roles.includes("manager")) await api.setManagerReps(u.id, d.reps, S.users.filter(r => hasR(r, "rep") && r.id !== u.id));
        if (d.newPw && d.newPw !== u.password) await api.setPassword(u, d.newPw);
        toast("تم الحفظ ✅");
      }
      S.udraft = null; S.users = null; go({ name: "home" }); loadUsers();
    } catch (e) { toast("تعذر الحفظ: " + (e.message || e.code)); b.disabled = false; b.textContent = isNew ? "إنشاء الحساب" : "حفظ التعديلات"; }
  };
  const tg = $("#tg"); if (tg) tg.onclick = async () => {
    try { await api.updateUser(u.id, { active: u.active === false }); toast(u.active === false ? "اتفعّل الحساب" : "اتوقف الحساب"); S.udraft = null; S.users = null; go({ name: "home" }); loadUsers(); }
    catch (e) { toast("تعذر: " + (e.message || e.code)); }
  };
  const del = $("#del"); if (del) del.onclick = () => {
    const el = document.createElement("div"); el.className = "sheet-bg";
    el.innerHTML = `<div class="sheet"><div class="grab"></div><h3>حذف ${esc(u.name)} نهائيًا؟</h3><p class="gray">الحساب هيتمسح ومش هيقدر يدخل تاني. للتأكيد اكتب اسم الدخول: <b dir="ltr">${esc(u.username)}</b></p><input class="tin" id="cf" dir="ltr"><div class="sbtns"><button class="btn ghost" id="sc">إلغاء</button><button class="btn reject" id="sk">حذف</button></div></div>`;
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add("on"));
    const close = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 250); };
    $("#sc", el).onclick = close;
    $("#sk", el).onclick = async () => {
      if ($("#cf", el).value.trim().toLowerCase() !== u.username) return toast("اكتب اسم الدخول صح");
      $("#sk", el).disabled = true;
      try { await api.deleteUser(u); close(); toast("اتحذف الحساب"); S.udraft = null; S.users = null; go({ name: "home" }); loadUsers(); }
      catch (e) { toast("تعذر الحذف: " + (e.message || e.code)); $("#sk", el).disabled = false; }
    };
  };
}

// ================= المهام =================
const canAssign = u => u.canTask === true || hasR(u, "admin");
const openTasks = () => (S.tin || []).filter(t => t.status === "open").length;
const tasksPill = () => { const n = openTasks(); return `<button class="pill" id="tk">${ic("clipboard-check", 15)} المهام${n ? `<i class="dotn">${n}</i>` : ""}</button>`; };
const today = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const dueTxt = t => t.due ? `<span class="${t.status === "open" && t.due < today() ? "late" : ""}">${ic("clock", 12)} ${new Date(t.due + "T00:00").toLocaleDateString("ar-EG-u-nu-latn", { day: "numeric", month: "short" })}</span>` : "";
const isSeen = t => t.status === "open" && t.seenAt > 0;
const isLate = t => t.status === "open" && !!t.due && t.due < today();
const canSeeAll = u => hasR(u, "sales") || hasR(u, "admin");
const taskBadge = t => t.status === "done" ? `<span class="badge fin">${ic("circle-check", 14)}خلصت</span>` : isSeen(t) ? `<span class="badge green">${ic("check", 14)}عرف المهمة</span>` : t.reopenNote ? `<span class="badge red">${ic("refresh-cw", 14)}اترجعت</span>` : `<span class="badge amber">${ic("clock", 14)}لسه معرفش</span>`;
function taskCard(t, tab) {
  return `<article class="card tcard ${t.status === "done" ? "fin" : isSeen(t) ? "seen" : ""}" data-tid="${t.id}"><div class="rowb">${taskBadge(t)}<span class="gray tmeta">${dueTxt(t)}</span></div>
    <div class="ttitle">${esc(t.title)}</div>${t.details ? `<div class="cd">${esc(t.details)}</div>` : ""}
    <div class="cmeta">${tab === "all" ? `من: ${esc(t.fromName)} ← إلى: ${esc(t.toName)}` : tab === "out" ? "إلى: " + esc(t.toName) : "من: " + esc(t.fromName)} · ${ago(t.createdAt)}</div>
    ${t.status === "done" && t.doneNote ? `<div class="nextl">${ic("check", 14)} ${esc(t.doneNote)}</div>` : ""}
    ${tab === "in" && t.status === "open" ? `<div class="cta">${ic("check", 16)} ${isSeen(t) ? "خلصتها؟ علّم عليها" : "عرفت المهمة؟"}</div>` : ""}
    ${t.status === "open" && t.reopenNote ? `<div class="nextl r">${ic("refresh-cw", 14)} ${esc(t.reopenNote)}</div>` : ""}</article>`;
}
function tasksView() {
  const tab = S.ttab || "in", sort = l => l.slice().sort((a, b) => (a.status === "done") - (b.status === "done") || b.updatedAt - a.updatedAt);
  const all = S.tall || [], src = tab === "in" ? S.tin || [] : tab === "out" ? S.tout || [] : all;
  const st = { new: t => t.status === "open" && !isSeen(t), seen: isSeen, done: t => t.status === "done", late: isLate };
  const n = k => src.filter(st[k]).length;
  let list = sort(src), filters = "";
  if (tab === "all") {
    const people = [...new Map(all.flatMap(t => [[t.toId, t.toName], [t.fromId, t.fromName]]))].sort((a, b) => a[1].localeCompare(b[1], "ar"));
    const f = S.tf || "all", p = S.tp || "";
    if (f !== "all") list = list.filter(st[f]);
    if (p) list = list.filter(t => t.toId === p || t.fromId === p);
    filters = `<div class="msel">${ic("user-round", 16)}<select id="tps"><option value="">كل الناس</option>${people.map(([id, nm]) => `<option value="${id}" ${id === p ? "selected" : ""}>${esc(nm)}</option>`).join("")}</select></div>
    <div class="chips">${[["all", "الكل"], ["new", "لسه معرفش"], ["seen", "عرف المهمة"], ["done", "خلصت"], ["late", "متأخرة"]].map(([k, l]) => `<button data-tf="${k}" class="${f === k ? "on" : ""}">${l}</button>`).join("")}</div>`;
  }
  const tabs = [["in", "مطلوبة مني"], ["out", "أنا طلبتها"], ...(canSeeAll(S.user) ? [["all", "كل المهام"]] : [])];
  const none = tab === "in" ? "مفيش مهام عليك" : tab === "out" ? "مطلبتش مهام لسه" : S.tall ? "مفيش مهام هنا" : "جاري التحميل...";
  return `${header("المهام", esc(S.user.name), backBtn())}
  <div class="stats"><div class="st a"><b>${n("new")}</b><span>لسه معرفش</span></div><div class="st g"><b>${n("seen")}</b><span>عرف المهمة</span></div><div class="st"><b>${n("done")}</b><span>خلصت</span></div></div>
  <div class="tabs">${tabs.map(([k, l]) => `<button data-tt="${k}" class="${tab === k ? "on" : ""}">${l}</button>`).join("")}</div>${filters}
  <main class="list">${list.length ? list.map(t => taskCard(t, tab)).join("") : empty(none, tab === "out" && canAssign(S.user) ? "اضغط + علشان تطلب مهمة من حد" : "")}</main>
  ${canAssign(S.user) && tab !== "all" ? `<button class="fab" id="nt">${ic("plus", 26)}</button>` : ""}`;
}
function taskView() {
  const t = [...(S.tin || []), ...(S.tout || []), ...(S.tall || [])].find(x => x.id === S.route.id);
  if (!t) return header("المهمة", "", backBtn()) + empty("المهمة مش موجودة", "يمكن اتلغت");
  const me = S.user.id, isTo = t.toId === me, isFrom = t.fromId === me;
  return `${header("المهمة", taskBadge(t), backBtn())}
  <main class="detail">
    <section class="box"><p class="big">${esc(t.title)}</p>${t.details ? `<p class="gray" style="white-space:pre-wrap">${esc(t.details)}</p>` : ""}
      <div class="meta"><div>${ic("user-round", 16)} طلبها: <b>${esc(t.fromName)}</b></div><div>${ic("user-round", 16)} مطلوبة من: <b>${esc(t.toName)}</b></div>
      <div>${ic("clock", 16)} اتطلبت: ${fmt(t.createdAt)}</div>${t.due ? `<div>${ic("clock", 16)} آخر معاد: <b>${dueTxt(t)}</b></div>` : ""}
      ${t.seenAt > 0 ? `<div>${ic("check", 16)} عرف المهمة: ${fmt(t.seenAt)}</div>` : ""}
      ${t.status === "done" ? `<div>${ic("circle-check", 16)} خلصت: ${fmt(t.doneAt)}</div>` : ""}</div></section>
    ${t.doneNote ? `<section class="box"><h3>ملاحظة التسليم</h3><p>${esc(t.doneNote)}</p></section>` : ""}
    ${t.status === "open" && t.reopenNote ? `<section class="box"><h3>سبب الرجوع</h3><p>${esc(t.reopenNote)}</p></section>` : ""}
    ${isFrom ? `<button class="btn ghost wide" id="tdel" style="margin:0 16px;width:calc(100% - 32px);color:#dc2626">${ic("x", 18)} إلغاء المهمة</button>` : ""}
  </main>
  ${isTo && t.status === "open" && !isSeen(t) ? `<div class="bar"><button class="btn approve wide" id="tseen">${ic("check", 18)} عرفت المهمة</button></div>` : ""}
  ${isTo && isSeen(t) ? `<div class="bar"><button class="btn primary wide" id="tdone">${ic("check", 18)} خلصتها</button></div>` : ""}
  ${isFrom && t.status === "done" ? `<div class="bar"><button class="btn reject wide" id="treo">${ic("refresh-cw", 18)} رجّعها (مش مظبوطة)</button></div>` : ""}`;
}
async function newTaskView() {
  if (!S.people) { try { S.people = (await api.people()).filter(u => u.id !== S.user.id); } catch { S.people = []; } }
  const d = S.tdraft;
  return `${header("مهمة جديدة", "اطلب من حد", backBtn())}
  <main class="form">
    <label>المطلوب إيه؟</label><input class="tin" id="tt" maxlength="150" value="${esc(d.title)}" placeholder="مثال: تحصيل فلوس صيدلية النور">
    <label>تفاصيل <span class="gray">(اختياري)</span></label><textarea class="tin" id="tdt" rows="3" placeholder="أي تفاصيل تساعده">${esc(d.details)}</textarea>
    <label>آخر معاد <span class="gray">(اختياري)</span></label><input class="tin" id="tdu" type="date" min="${today()}" value="${esc(d.due)}">
    <label>مطلوبة من</label>
    <div class="mgrs">${S.people.map(p => `<button class="mg ${d.toId === p.id ? "on" : ""}" data-to="${p.id}"><span class="av">${esc(p.name[0])}</span><b>${esc(p.name)} <span class="gray" style="font-weight:400;font-size:12px">${esc(RL(p).map(r => ROLES[r] || r).join(" + "))}</span></b><i>${ic("check", 16)}</i></button>`).join("") || '<div class="gray">مفيش موظفين</div>'}</div>
  </main>
  <div class="bar"><button class="btn primary wide" id="tsend">${ic("send", 18)} إرسال المهمة</button></div>`;
}
function noteSheet(title, hint, required, okLabel, okClass, cb) {
  const el = document.createElement("div"); el.className = "sheet-bg";
  el.innerHTML = `<div class="sheet"><div class="grab"></div><h3>${title}</h3><p class="gray">${hint}</p><textarea id="nt" rows="3" placeholder="${required ? "مطلوب" : "اختياري"}"></textarea><div class="sbtns"><button class="btn ghost" id="sc">إلغاء</button><button class="btn ${okClass}" id="sk">${okLabel}</button></div></div>`;
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add("on"));
  const close = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 250); };
  $("#sc", el).onclick = close; el.onclick = e => { if (e.target === el) close(); };
  $("#sk", el).onclick = async () => {
    const v = $("#nt", el).value.trim(); if (required && !v) return toast("اكتب السبب");
    $("#sk", el).disabled = true;
    try { await cb(v); close(); } catch (e) { toast("تعذر: " + (e.code || e.message)); $("#sk", el).disabled = false; }
  };
}
function bindTasks() {
  $("#bk").onclick = () => go({ name: "home" });
  document.querySelectorAll("[data-tt]").forEach(b => b.onclick = () => { S.ttab = b.dataset.tt; render(); });
  if (S.ttab === "all") watchAll();
  document.querySelectorAll("[data-tf]").forEach(b => b.onclick = () => { S.tf = b.dataset.tf; render(); });
  const tps = $("#tps"); if (tps) tps.onchange = () => { S.tp = tps.value; render(); };
  document.querySelectorAll("[data-tid]").forEach(c => c.onclick = () => go({ name: "task", id: c.dataset.tid }));
  const nt = $("#nt"); if (nt) nt.onclick = () => { S.tdraft = { title: "", details: "", due: "", toId: "" }; S.people = null; go({ name: "newtask" }); };
}
function bindTask() {
  $("#bk").onclick = () => go({ name: "tasks" });
  const id = S.route.id;
  const sn = $("#tseen"); if (sn) sn.onclick = async () => { sn.disabled = true; try { await api.seenTask(id); toast("تمام ✅ اتبلّغ إنك عرفت المهمة"); render(); } catch (e) { toast("تعذر: " + (e.code || e.message)); sn.disabled = false; } };
  const dn = $("#tdone"); if (dn) dn.onclick = () => noteSheet("تأكيد إنها خلصت", "اللي طلبها هيوصله إشعار إنها خلصت.", false, "خلصت", "approve", async v => { await api.doneTask(id, v); toast("تمام ✅ اتبلّغ إنها خلصت"); go({ name: "tasks" }); });
  const ro = $("#treo"); if (ro) ro.onclick = () => noteSheet("ترجيع المهمة", "اكتب ليه مش مظبوطة علشان يعدّلها.", true, "رجّعها", "reject", async v => { await api.reopenTask(id, v); toast("اترجعت"); go({ name: "tasks" }); });
  const dl = $("#tdel"); if (dl) dl.onclick = async () => { if (!confirm("تلغي المهمة دي؟")) return; try { await api.deleteTask(id); toast("اتلغت"); S.ttab = "out"; go({ name: "tasks" }); } catch (e) { toast("تعذر: " + (e.code || e.message)); } };
}
function bindNewTask() {
  const d = S.tdraft;
  $("#bk").onclick = () => go({ name: "tasks" });
  $("#tt").oninput = e => d.title = e.target.value; $("#tdt").oninput = e => d.details = e.target.value; $("#tdu").onchange = e => d.due = e.target.value;
  document.querySelectorAll("[data-to]").forEach(b => b.onclick = () => { d.toId = b.dataset.to; render(); });
  $("#tsend").onclick = async () => {
    if (!d.title.trim()) return toast("اكتب المطلوب");
    if (!d.toId) return toast("اختار مين هيعملها");
    const p = S.people.find(x => x.id === d.toId), b = $("#tsend"); b.disabled = true; b.textContent = "جاري الإرسال...";
    try { await api.createTask(S.user, { title: d.title.trim(), details: d.details.trim(), due: d.due || "", toId: p.id, toName: p.name }); toast("اتبعتت المهمة لـ " + p.name); S.ttab = "out"; go({ name: "tasks" }); }
    catch (e) { toast("تعذر الإرسال: " + (e.code || e.message)); b.disabled = false; b.innerHTML = ic("send", 18) + " إرسال المهمة"; }
  };
}
function askNotifyPermission() {
  try { if (!window.Android && "Notification" in window && Notification.permission === "default") Notification.requestPermission(); } catch {}
}

function detailView() {
  const r = findReq(S.route.id);
  if (!r) return header("الطلب", "", backBtn()) + empty("الطلب غير موجود", "");
  const s = steps(r), last = s.length - 1;
  const track = `<div class="vs">${s.map((x, i) => `<div class="vstep ${x.st}"><div class="vl"><div class="dot">${x.st === "done" ? ic("check", 16) : x.st === "rejected" ? ic("x", 16) : x.st === "current" ? '<i class="pulse"></i>' : ""}</div>${i < last ? `<div class="vline ${s[i + 1].st !== "pending" && x.st === "done" ? "done" : ""}"></div>` : ""}</div><div class="vb"><div class="vh"><b>${x.label}</b>${x.time ? `<time>${fmt(x.time)}</time>` : ""}</div><div class="vt ${x.st}">${x.text}${x.by && (x.st === "done" || x.st === "rejected") && i > 0 && i < last ? ` · ${esc(x.by)}` : ""}${x.st === "current" && x.by ? ` · ${esc(x.by)}` : ""}</div>${x.note ? `<div class="vn ${x.st}">${esc(x.note)}</div>` : ""}</div></div>`).join("")}</div>`;
  return `${header("تفاصيل الطلب", `رقم ${esc(r.id.slice(-5).toUpperCase())}`, backBtn())}
  <main class="detail">
    <section class="box"><div class="rowb">${badge(r)}<span class="gray">${fmt(r.createdAt)}</span></div><p class="big">${esc(r.details)}</p><div class="meta"><div>${ic("user-round", 16)} المندوب: <b>${esc(r.repName)}</b></div><div>${ic("user-round", 16)} المدير المباشر: <b>${esc(r.managerName)}</b></div></div></section>
    ${r.hasImage ? `<section class="box"><h3>صورة الفاتورة</h3><img class="inv" id="invimg" src="${placeholderImg()}" alt=""><div class="gray" id="imgmsg">جاري تحميل الصورة...</div></section>` : ""}
    ${r.hasReceipt ? `<section class="box"><h3>صورة إيصال الاستلام</h3><img class="inv" id="rcimg" src="${placeholderImg()}" alt=""><div class="gray" id="rcmsg">جاري تحميل الصورة...</div></section>` : ""}
    <section class="box"><h3>مراحل الطلب</h3>${track}</section>
  </main>
  ${!myTurn(S.user, r) ? "" : r.stage === "receipt"
    ? `<div class="bar"><button class="btn approve wide" id="rcv">${ic("camera", 18)} استلمت – ارفع صورة الإيصال</button></div>`
    : r.stage === "warehouse"
    ? `<div class="bar"><button class="btn reject" id="rj">${ic("x", 18)} مش متاح</button><button class="btn approve" id="ap">${ic("check", 18)} تم الصرف</button></div>`
    : `<div class="bar"><button class="btn reject" id="rj">${ic("x", 18)} رفض</button><button class="btn approve" id="ap">${ic("check", 18)} موافقة</button></div>`}`;
}

async function newView() {
  try { const fresh = await api.me(S.user.id); S.user = { ...S.user, ...fresh, roles: RL(fresh), role: S.user.role }; } catch {}
  const ms = await api.managers(S.user), d = S.draft;
  return `${header("طلب جديد", "مندوب مبيعات", backBtn())}
  <main class="form">
    <label>تفاصيل الطلب</label><textarea id="dt" rows="4" placeholder="اكتب تفاصيل الأوردر...">${esc(d.details)}</textarea>
    <label>صورة الفاتورة / الأوردر <span class="gray">(اختياري)</span></label>
    <div class="photo ${d.image ? "has" : ""}" id="ph">${d.image ? `<img src="${d.image}">` : `<div class="pe">${ic("camera", 30)}<b>اضغط لالتقاط أو اختيار صورة</b><span>كاميرا أو معرض الصور</span></div>`}</div>
    ${d.image ? `<button class="link" id="rp">${ic("refresh-cw", 15)} تغيير الصورة</button>` : ""}
    <label>إرسال إلى المدير المباشر</label>
    <div class="mgrs">${ms.map(m => `<button class="mg ${d.managerId === m.id ? "on" : ""}" data-m="${m.id}"><span class="av">${esc(m.name[0])}</span><b>${esc(m.name)}</b><i>${ic("check", 16)}</i></button>`).join("") || '<div class="gray">مفيش مدير متاح ليك. كلم مدير النظام يحددلك مديرك.</div>'}</div>
    <input type="file" id="fi" accept="image/*" hidden>
  </main>
  <div class="bar"><button class="btn primary wide" id="sd">${ic("send", 18)} إرسال الطلب</button></div>`;
}

function decisionSheet(action) {
  const yes = action === "approve", r = findReq(S.route.id);
  const wh = r.stage === "warehouse";
  const nextName = yes ? (NEXT[r.stage] === "approved" ? "المندوب كطلب معتمد" : NEXT[r.stage] === "warehouse" ? "المخزن كإذن صرف" : NEXT[r.stage] === "receipt" ? "المندوب علشان يستلم" : STEP_LABEL[NEXT[r.stage]]) : "";
  const el = document.createElement("div"); el.className = "sheet-bg";
  el.innerHTML = `<div class="sheet"><div class="grab"></div><h3>${yes ? (wh ? "تأكيد الصرف" : "تأكيد الموافقة") : (wh ? "ليه مش متاح؟" : "سبب الرفض")}</h3><p class="gray">${yes ? `سيتم تحويل الطلب إلى ${nextName}.` : "اكتب السبب ليظهر للمندوب."}</p><textarea id="nt" rows="3" placeholder="${yes ? "ملاحظة (اختياري)" : "السبب (مطلوب)"}"></textarea><div class="sbtns"><button class="btn ghost" id="sc">إلغاء</button><button class="btn ${yes ? "approve" : "reject"}" id="sk">${yes ? (wh ? "تم الصرف" : "موافقة") : "رفض"}</button></div></div>`;
  document.body.appendChild(el); requestAnimationFrame(() => el.classList.add("on"));
  const close = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 250); };
  $("#sc", el).onclick = close; el.onclick = e => { if (e.target === el) close(); };
  $("#sk", el).onclick = async () => {
    const note = $("#nt", el).value.trim();
    if (!yes && !note) return toast("اكتب سبب الرفض");
    $("#sk", el).disabled = true;
    try { await api.act(S.user, S.route.id, action, note); close(); toast(yes ? (wh ? "تمام ✅ اتبلّغ المندوب يستلم" : "تمت الموافقة وتحويل الطلب") : "تم رفض الطلب"); go({ name: "home" }); }
    catch (e) { toast("تعذر التنفيذ: " + (e.message || e.code)); $("#sk", el).disabled = false; }
  };
}

function receiveSheet() {
  const id = S.route.id, el = document.createElement("div"); el.className = "sheet-bg"; let img = "", thumb = "";
  const draw = () => {
    el.innerHTML = `<div class="sheet"><div class="grab"></div><h3>تأكيد الاستلام</h3><p class="gray">صوّر الإيصال اللي استلمت بيه. بعدها الطلب يبقى عملية كاملة ناجحة.</p>
      <div class="photo ${img ? "has" : ""}" id="rph">${img ? `<img src="${img}">` : `<div class="pe">${ic("camera", 30)}<b>صورة الإيصال (مطلوبة)</b><span>كاميرا أو معرض الصور</span></div>`}</div>
      <input type="file" id="rfi" accept="image/*" hidden><textarea id="nt" rows="2" placeholder="ملاحظة (اختياري)" style="margin-top:10px"></textarea>
      <div class="sbtns"><button class="btn ghost" id="sc">إلغاء</button><button class="btn approve" id="sk" ${img ? "" : "disabled"}>استلمت</button></div></div>`;
    $("#sc", el).onclick = close; $("#rph", el).onclick = () => $("#rfi", el).click();
    $("#rfi", el).onchange = async e => { const f = e.target.files[0]; if (!f) return; try { img = await shrinkImage(f); for (const [mx, q] of [[1000, 0.5], [900, 0.45], [800, 0.4]]) { if (img.length < 600000) break; img = await shrinkImage(f, mx, q); } thumb = await shrinkImage(f, 180, 0.55); const n = $("#nt", el).value; draw(); $("#nt", el).value = n; } catch (err) { toast(err.message); } };
    $("#sk", el).onclick = async () => {
      if (!img) return toast("ارفع صورة الإيصال");
      $("#sk", el).disabled = true;
      try { await api.receive(S.user, id, img, thumb, $("#nt", el).value.trim()); close(); toast("تمام ✅ العملية كملت بنجاح"); go({ name: "home" }); }
      catch (e) { toast("تعذر: " + (e.message || e.code)); $("#sk", el).disabled = false; }
    };
  };
  const close = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 250); };
  document.body.appendChild(el); draw(); requestAnimationFrame(() => el.classList.add("on"));
  el.addEventListener("click", e => { if (e.target === el) close(); });
}

// ---------- التنقل والربط ----------
// بنحمّل بس اللي محتاجينه علشان نوفّر قراءات Firebase
function listen() {
  stopListening();
  const u = S.user, refresh = () => { if (S.route.name === "home" && !document.querySelector(".sheet-bg")) render(); };
  if (u.role === "admin") { if (S.tab === "orders") S.subs.push(api.watch({ month: S.month }, l => { S.list = l; refresh(); })); else S.list = []; if (!S.users) loadUsers(); return; }
  if (u.role === "rep") { S.subs.push(api.watch({ repId: u.id, month: S.month }, l => {
    S.list = l; refresh();
    if (S.month === monthKey()) attention("rep", l.filter(r => ["receipt", "rejected"].includes(r.stage)), r => r.stage === "receipt" ? "📦 طلبك اتصرف من المخزن – استلم وارفع الإيصال" : "❌ اترفض طلبك", r => r.details);
  })); return; }
  const todoF = u.role === "manager" ? { managerId: u.id, stage: "manager" } : { stage: u.role };
  let tA = [], tB = [];
  const merge = () => { S.todo = [...tA, ...tB]; refresh(); attention("todo:" + u.role, S.todo, r => r.stage === "warehouse" ? "📦 إذن صرف جديد" : "📋 طلب جديد مستنيك", r => `${r.repName}: ${r.details}`); };
  S.subs.push(api.watch(todoF, l => { tA = l; merge(); }));
  if (u.role === DISPATCH_BY && u.role !== "warehouse") S.subs.push(api.watch({ stage: "warehouse" }, l => { tB = l; merge(); }));
  if ((S.tab || "todo") !== "todo") {
    const f = u.role === "manager" ? { managerId: u.id, month: S.month } : { month: S.month };
    S.subs.push(api.watch(f, l => { S.list = l; refresh(); }));
  } else S.list = [];
}
function stopListening() { S.subs.forEach(f => f()); S.subs = []; }
function watchTasks() {
  stopTasks(); const u = S.user;
  S.tsubs = [
    api.watchTasks("toId", u.id, l => { S.tin = l; attention("tin", l.filter(t => t.status === "open"), t => "📌 مهمة جديدة من " + t.fromName, t => t.title); if (["home", "tasks", "task"].includes(S.route.name) && !document.querySelector(".sheet-bg")) render(); }),
    api.watchTasks("fromId", u.id, l => { S.tout = l; attention("tseen", l.filter(isSeen), t => "🟢 " + t.toName + " عرف المهمة", t => t.title); attention("tdone", l.filter(t => t.status === "done"), t => "✔️ " + t.toName + " خلّص المهمة", t => t.title); if (["home", "tasks", "task"].includes(S.route.name) && !document.querySelector(".sheet-bg")) render(); })
  ];
  startSession();
}
// "كل المهام" بتتحمّل بس وهي مفتوحة (توفير قراءات)
function watchAll() {
  if (S.allSub || !canSeeAll(S.user)) return;
  S.allSub = api.watchAllTasks(l => { S.tall = l; if (["tasks", "task"].includes(S.route.name) && !document.querySelector(".sheet-bg")) setTimeout(render, 0); });
}
function stopAll() { if (S.allSub) S.allSub(); S.allSub = null; S.tall = null; }
function stopTasks() { (S.tsubs || []).forEach(f => f()); S.tsubs = []; stopAll(); }
async function logoutAll() { stopListening(); stopTasks(); endSession(); await api.logout(); S.user = null; S.users = null; S.todo = []; S.list = []; S.tin = []; S.tout = []; S.ttab = null; S.tf = null; S.tp = null; render(); }
function go(route) { if (route.name === "home") stopAll(); S.route = route; render(); const a = $("#app"); if (a) a.scrollTop = 0; window.scrollTo(0, 0); }
window.handleBack = () => {
  const lb = document.querySelector(".lightbox"); if (lb) { lb.remove(); return true; }
  const sh = document.querySelector(".sheet-bg"); if (sh) { sh.remove(); return true; }
  if (S.user && S.route.name === "report") { S.month = monthKey(); listen(); go({ name: "home" }); return true; }
  if (S.user && S.route.name === "user") { S.udraft = null; go({ name: "home" }); return true; }
  if (S.user && ["task", "newtask"].includes(S.route.name)) { go({ name: "tasks" }); return true; }
  if (S.user && S.route.name !== "home") { go({ name: "home" }); return true; }
  return false;
};

async function render() {
  const app = $("#app");
  if (!S.user) { app.className = "screen"; app.innerHTML = loginView(); bindLogin(); return; }
  app.className = "screen in";
  if (S.route.name === "home" && S.user.role === "admin") { app.innerHTML = adminView(); bindAdmin(); }
  else if (S.route.name === "user") { app.innerHTML = userView(); bindUser(); }
  else if (S.route.name === "tasks") { app.innerHTML = tasksView(); bindTasks(); }
  else if (S.route.name === "task") { app.innerHTML = taskView(); bindTask(); }
  else if (S.route.name === "newtask") { app.innerHTML = await newTaskView(); bindNewTask(); }
  else if (S.route.name === "home") { app.innerHTML = homeView(); bindHome(); }
  else if (S.route.name === "detail") { app.innerHTML = detailView(); bindDetail(); }
  else if (S.route.name === "new") { app.innerHTML = await newView(); bindNew(); }
  else if (S.route.name === "report") { app.innerHTML = reportView(); bindReport(); }
}
function bindLogin() {
  $("#lf").onsubmit = async e => {
    e.preventDefault(); const b = $("#lb"); b.disabled = true; b.textContent = "جاري الدخول..."; $("#err").textContent = "";
    try { S.user = pickRole(await api.login($("#u").value, $("#p").value)); await loadFlow(); S.route = { name: "home" }; S.tab = null; S.month = monthKey(); listen(); watchTasks(); askNotifyPermission(); render(); }
    catch (err) { $("#err").textContent = err.message; b.disabled = false; b.textContent = "تسجيل الدخول"; }
  };
}
function bindHome() {
  $("#lo").onclick = logoutAll;
  const tk = $("#tk"); if (tk) tk.onclick = () => { S.ttab = null; go({ name: "tasks" }); };
  const sw = $("#sw"); if (sw) sw.onclick = () => {
    const el = document.createElement("div"); el.className = "sheet-bg";
    el.innerHTML = `<div class="sheet"><div class="grab"></div><h3>تشتغل بأنهي وظيفة؟</h3><div class="mgrs">${RL(S.user).map(r => `<button class="mg ${r === S.user.role ? "on" : ""}" data-sr="${r}"><span class="av">${esc((ROLES[r] || r)[0])}</span><b>${esc(ROLES[r] || r)}</b><i>${ic("check", 16)}</i></button>`).join("")}</div></div>`;
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add("on"));
    el.onclick = e => { if (e.target === el) { el.classList.remove("on"); setTimeout(() => el.remove(), 250); } };
    el.querySelectorAll("[data-sr]").forEach(b => b.onclick = () => {
      S.user = { ...S.user, role: b.dataset.sr }; try { localStorage.setItem("bmc_role_" + S.user.id, S.user.role); } catch {}
      el.remove(); S.tab = null; S.todo = []; S.list = []; listen(); render(); toast("بقيت شغال كـ " + (ROLES[S.user.role] || S.user.role));
    });
  };
  document.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => { S.tab = b.dataset.tab; listen(); render(); });
  const ms = $("#msel"); if (ms) ms.onchange = () => { S.month = ms.value; listen(); render(); };
  document.querySelectorAll(".card").forEach(c => c.onclick = () => go({ name: "detail", id: c.dataset.id }));
  const nr = $("#nr"); if (nr) nr.onclick = () => { S.draft = { details: "", managerId: "", image: "", thumb: "" }; go({ name: "new" }); };
}
function bindDetail() {
  $("#bk").onclick = () => go({ name: "home" });
  const ap = $("#ap"), rj = $("#rj"); if (ap) ap.onclick = () => decisionSheet("approve"); if (rj) rj.onclick = () => decisionSheet("reject");
  const rcv = $("#rcv"); if (rcv) rcv.onclick = receiveSheet;
  const rc = $("#rcimg");
  if (rc) { const id = S.route.id; api.receiptImage(id).then(src => { if (S.route.id !== id || !document.body.contains(rc)) return; if (src) { rc.src = src; $("#rcmsg").remove(); } else $("#rcmsg").textContent = "الصورة غير متاحة"; }).catch(() => { const m = $("#rcmsg"); if (m) m.textContent = "تعذر تحميل الصورة"; });
    rc.onclick = () => { const lb = document.createElement("div"); lb.className = "lightbox"; lb.innerHTML = `<img src="${rc.src}">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); }; }
  const img = $("#invimg");
  if (img) {
    const id = S.route.id;
    api.image(id).then(src => { if (S.route.id !== id || !document.body.contains(img)) return; if (src) { img.src = src; $("#imgmsg").remove(); } else $("#imgmsg").textContent = "الصورة غير متاحة"; })
      .catch(() => { const m = $("#imgmsg"); if (m) m.textContent = "تعذر تحميل الصورة"; });
    img.onclick = () => { const lb = document.createElement("div"); lb.className = "lightbox"; lb.innerHTML = `<img src="${img.src}">`; lb.onclick = () => lb.remove(); document.body.appendChild(lb); };
  }
}
function bindNew() {
  const d = S.draft;
  $("#bk").onclick = () => go({ name: "home" });
  $("#dt").oninput = e => d.details = e.target.value;
  const pick = () => $("#fi").click(); $("#ph").onclick = pick; const rp = $("#rp"); if (rp) rp.onclick = pick;
  $("#fi").onchange = async e => { const f = e.target.files[0]; if (!f) return; try { d.image = await shrinkImage(f);
      // لو لسه تقيلة (صورة ضخمة/مليانة تفاصيل) نصغّرها أكتر لحد ما تبقى أقل من ~600KB
      for (const [mx, q] of [[1000, 0.5], [900, 0.45], [800, 0.4]]) { if (d.image.length < 600000) break; d.image = await shrinkImage(f, mx, q); }
      d.thumb = await shrinkImage(f, 180, 0.55); render(); } catch (err) { toast(err.message); } };
  document.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { d.managerId = b.dataset.m; render(); });
  $("#sd").onclick = async () => {
    if (!d.details.trim()) return toast("اكتب تفاصيل الطلب");
    if (!d.managerId) return toast("اختر المدير المباشر");
    const b = $("#sd"); b.disabled = true; b.textContent = "جاري الإرسال...";
    try { await api.create(S.user, { ...d, details: d.details.trim() }); toast("تم إرسال الطلب للمدير"); S.tab = "all"; go({ name: "home" }); }
    catch (err) { toast("تعذر الإرسال: " + (err.code || err.message)); b.disabled = false; b.innerHTML = ic("send", 18) + " إرسال الطلب"; }
  };
}

async function loadFlow() { try { const f = await api.flow(); applyFlow(f && f.stages, f && f.dispatchBy); } catch { applyFlow(null); } }
async function loadReport() {
  const m = S.month;
  try { const rows = await api.fetch({ month: m }); if (S.month !== m) return; S.report = { ...(S.report || {}), rows: rows.sort((a, b) => a.createdAt - b.createdAt) }; }
  catch (e) { S.report = { rows: [], msg: "تعذر التحميل: " + (e.code || e.message) }; }
  if (S.route.name === "report") render();
}
function bindReport() {
  const msg = t => { S.report.msg = t; const el = $("#rmsg"); if (el) el.textContent = t; };
  $("#bk").onclick = () => { S.month = monthKey(); listen(); go({ name: "home" }); };
  if (S.user.role === "admin") { /* بعد الرجوع من التقرير يفضل على تبويب البيانات */ S.tab = "data"; }
  $("#msel").onchange = e => { S.month = e.target.value; S.report = null; render(); loadReport(); };
  const ex = $("#exp");
  if (ex) ex.onclick = async () => {
    const rows = S.report.rows.filter(r => ["approved", "rejected"].includes(r.stage)), dir = "BMC/" + S.month; ex.disabled = true;
    try {
      if (!saveFile(dir, `BMC ${S.month}.csv`, "text/csv", utf8b64(buildCsv(rows)))) throw new Error("تعذر حفظ ملف Excel");
      let n = 0;
      for (const r of rows.filter(r => r.hasImage || r.hasReceipt)) {
        const src = r.hasImage ? await api.image(r.id) : "";
        if (src && src.startsWith("data:image/jpeg;base64,")) saveFile(dir, r.id.slice(-5).toUpperCase() + ".jpg", "image/jpeg", src.split(",")[1]);
        if (r.hasReceipt) { const rc = await api.receiptImage(r.id); if (rc && rc.startsWith("data:image/jpeg;base64,")) saveFile(dir, r.id.slice(-5).toUpperCase() + "-receipt.jpg", "image/jpeg", rc.split(",")[1]); }
        msg(`جاري حفظ الصور ${++n}...`);
      }
      render(); msg(`تم ✅ اتحفظ ملف Excel و ${n} صورة في Download/BMC/${S.month}`);
    } catch (e) { msg("فشل التنزيل: " + (e.code || e.message)); ex.disabled = false; }
  };
  const del = $("#del");
  if (del) del.onclick = () => {
    const el = document.createElement("div"); el.className = "sheet-bg";
    el.innerHTML = `<div class="sheet"><div class="grab"></div><h3>مسح ${monthName(S.month)} نهائيًا؟</h3><p class="gray">هيتمسح ${S.report.rows.filter(r => ["approved", "rejected"].includes(r.stage)).length} طلب خلصان (معتمد أو مرفوض) وصورهم من السيرفر ومش هيرجعوا. الطلبات اللي لسه بتمشي مش هتتمسح. اتأكد إنك نزّلت البيانات الأول لو محتاجها. للتأكيد اكتب: <b dir="ltr">${S.month}</b></p><input class="tin" id="cf" dir="ltr" placeholder="${S.month}"><div class="sbtns"><button class="btn ghost" id="sc">إلغاء</button><button class="btn reject" id="sk">مسح</button></div></div>`;
    document.body.appendChild(el); requestAnimationFrame(() => el.classList.add("on"));
    const close = () => { el.classList.remove("on"); setTimeout(() => el.remove(), 250); };
    $("#sc", el).onclick = close;
    $("#sk", el).onclick = async () => {
      if ($("#cf", el).value.trim() !== S.month) return toast("اكتب الشهر زي ما هو مكتوب");
      $("#sk", el).disabled = true; close();
      try { const ids = S.report.rows.filter(r => ["approved", "rejected"].includes(r.stage)).map(r => r.id), kept = S.report.rows.length - ids.length; await api.remove(ids, n => msg(`جاري المسح ${n}/${ids.length}...`)); S.report = { msg: `تم مسح ${ids.length} طلب من السيرفر` + (kept ? ` (فضل ${kept} لسه بيمشي)` : "") }; render(); loadReport(); }
      catch (e) { msg("فشل المسح: " + (e.code || e.message)); }
    };
  };
}

(async () => {
  try { S.user = pickRole(await api.restore()); } catch { S.user = null; }
  if (S.user) { await loadFlow(); listen(); watchTasks(); }
  render();
})();
})();
