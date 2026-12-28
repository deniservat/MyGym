/* coach.js — parser local de comidas + guía por ciclo. Sin red ni IA externa.
   Usa globals de index.html (X, XS, XK, food, allF, mk2, rp, ND, ph, cs, db, D, V...). Reglas editables en PHR / GP / SYN0. */
const NA = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const NW = { un: 1, uno: 1, una: 1, one: 1, dos: 2, two: 2, tres: 3, three: 3, cuatro: 4, four: 4, cinco: 5, five: 5, seis: 6 };
// alias -> id | [id cocido, id seco]. Ampliable desde la app con X("syn") = {alias: id}
const SYN0 = {
  huevo: "b_huevo", huevos: "b_huevo", egg: "b_huevo", eggs: "b_huevo",
  hummus: "b_hummus", humus: "b_hummus",
  "yogur griego": "b_greek-yogurt-natural", "yogurt griego": "b_greek-yogurt-natural", "greek yogurt": "b_greek-yogurt-natural", "yogur natural": "b_greek-yogurt-natural",
  "yogur de soja": "b_yogur-de-soja", "soy yogurt": "b_yogur-de-soja",
  kale: "b_kale", "col rizada": "b_kale", puerro: "b_puerro", puerros: "b_puerro", leek: "b_puerro",
  arvejas: "b_arvejas-cocidas", arveja: "b_arvejas-cocidas", guisantes: "b_arvejas-cocidas", peas: "b_arvejas-cocidas",
  "harina de garbanzos": "b_harina-de-garbanzos", "chickpea flour": "b_harina-de-garbanzos",
  "proteina de arveja": "b_proteina-de-arveja", "pea protein": "b_proteina-de-arveja",
  "tofu ahumado": "b_smoked-tofu", "smoked tofu": "b_smoked-tofu", tofu: "b_tofu-natural",
  ricotta: "b_ricotta", cottage: "b_cottage-cheese", "queso cottage": "b_cottage-cheese", cheddar: "b_cheddar-extra-mature",
  almendras: "b_almendras", almonds: "b_almendras", nueces: "b_nueces", walnuts: "b_nueces",
  "peanut butter": "b_peanut-butter", "manteca de mani": "b_peanut-butter", "pasta de mani": "b_peanut-butter",
  "aceite de oliva": "b_aceite-de-oliva", "olive oil": "b_aceite-de-oliva", aceite: "b_aceite-de-oliva",
  tomate: "b_tomate", tomates: "b_tomate", tomatoes: "b_tomate", "tomates cherry": "b_tomates-cherry", champinones: "b_champinones", hongos: "b_champinones", mushrooms: "b_champinones",
  papa: "b_papa", papas: "b_papa", potato: "b_papa", potatoes: "b_papa", choclo: "b_choclo", corn: "b_choclo", lechuga: "b_lechuga", lettuce: "b_lechuga",
  rabanitos: "b_rabanitos", datiles: "b_datiles", dates: "b_datiles", limon: "b_limon", lemon: "b_limon", mostaza: "b_mostaza", "salsa de soja": "b_salsa-de-soja", "soy sauce": "b_salsa-de-soja",
  edamame: "b_edamame-cocido", agua: "b_agua", water: "b_agua", "repollitos de bruselas": "b_repollitos-de-bruselas", "brussels sprouts": "b_repollitos-de-bruselas",
  lentejas: ["b_lentejas-cocidas", "b_lentejas-secas"], lentils: ["b_lentejas-cocidas", "b_lentejas-secas"],
  garbanzos: ["b_garbanzos-cocidos", "b_garbanzos-secos"], chickpeas: ["b_garbanzos-cocidos", "b_garbanzos-secos"],
  "kidney beans": ["b_kidney-beans-cocidos", "b_kidney-beans-secos"], porotos: ["b_kidney-beans-cocidos", "b_kidney-beans-secos"],
};
// gramos por medida, específicos por ingrediente (no todo pesa igual que una cda de aceite)
const EQ = {
  "b_hummus": { cda: 20 }, "b_greek-yogurt-natural": { cda: 20 }, "b_yogur-de-soja": { cda: 20 }, "b_cottage-cheese": { cda: 20 }, "b_ricotta": { cda: 20 },
  "b_aceite-de-oliva": { cda: 13, cdita: 4.5 }, "b_peanut-butter": { cda: 16 }, "b_arvejas-cocidas": { cda: 12 }, "b_proteina-de-arveja": { cda: 8, cdita: 3 },
  "b_harina-de-garbanzos": { cda: 8, cdita: 3 }, "b_cheddar-extra-mature": { cda: 7 }, "b_mostaza": { cda: 15, cdita: 5 },
};
const GEN = { cda: 15, taza: 150, punado: 25, porc: 100, plato: 250, bowl: 300 };
const DEFQ = (f) => (/Verduras/.test(f.cat || "") ? 80 : /Frutos/.test(f.cat || "") ? 25 : /Legumbres|Proteínas/.test(f.cat || "") ? 100 : 50);
const UNITS = [
  ["cdita", /\b(cucharaditas?|cdtas?|cditas?|tsp|teaspoons?)\b/], ["cda", /\b(cucharadas?|cdas?|tbsp|tablespoons?|spoons?)\b/],
  ["taza", /\b(tazas?|cups?)\b/], ["punado", /\b(punados?|handfuls?)\b/], ["porc", /\b(porciones?|porcion|servings?|portions?)\b/],
  ["plato", /\b(platos?|plates?)\b/], ["bowl", /\b(bowls?|cuencos?)\b/], ["ud", /\b(unidades?|uds?|units?|piezas?)\b/],
];
function aliases() {
  const m = new Map(Object.entries(SYN0)), u = X("syn") || {};
  Object.entries(u).forEach(([k, v]) => m.set(NA(k), v));
  allF().forEach((f) => { const k = NA(f.n); if (!m.has(k)) m.set(k, f.id); });
  return [...m.entries()].sort((a, b) => b[0].length - a[0].length);
}
function findFood(seg) {
  for (const [k, v] of aliases()) {
    if (!new RegExp("(^|[^a-z])" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "s?($|[^a-z])").test(seg)) continue;
    if (!Array.isArray(v)) return food(v) ? { id: v } : null;
    const dry = /\b(seco|secos|secas|seca|dry|dried|crudo|crudos|raw)\b/.test(seg), ck = /\b(cocid|cooked|hervid|boiled)/.test(seg);
    return { id: dry ? v[1] : v[0], amb: !dry && !ck ? "Asumí cocido; si es seco, cambialo" : "" };
  }
  return null;
}
function qty(seg, f) {
  let est = false, why = [], q = 1, g = null, m;
  const half = /\b(medio|media|half|1\/2)\b/.test(seg), quart = /\b(cuarto|quarter|1\/4)\b/.test(seg);
  const gen = /generos|heaping|abundante|bastante/.test(seg), sm = /peque|chic[oa]|small|poquito|un poco/.test(seg), lg = /grande|large|\bxl\b|\bbig\b/.test(seg);
  if ((m = seg.match(/(\d+(?:[.,]\d+)?)\s*(kg|ml|g|gr|grs|gramos?)\b/))) {
    g = parseFloat(m[1].replace(",", ".")) * (m[2] == "kg" ? 1000 : 1);
    return { g, est: false, why: "" };
  }
  m = seg.match(/\b(\d+(?:[.,]\d+)?|un|uno|una|dos|tres|cuatro|cinco|seis|one|two|three|four|five)\b/);
  const hasN = !!m;
  if (m) q = isNaN(m[1]) && !/^\d/.test(m[1]) ? NW[m[1]] : parseFloat(m[1].replace(",", "."));
  if (half) { q = hasN && q > 1 ? q * 0.5 : 0.5; }
  else if (quart) q = 0.25;
  let u = (UNITS.find(([, r]) => r.test(seg)) || [])[0];
  if (!u && f && f.ud && (hasN || half || quart)) u = "ud";
  const mod = gen ? 1.5 : sm ? 0.7 : 1;
  if (gen) why.push("generosa ×1.5"); if (sm) why.push("pequeña ×0.7");
  if (u == "ud" && f && f.ud) { g = q * f.ud * (lg && !/\bxl\b/.test(seg) ? 1.3 : 1) * mod; est = half || quart || gen || sm || (lg && !/\bxl\b/.test(seg)) || !hasN; if (est) why.push("tamaño aproximado"); return { g, est, why: why.join(", ") }; }
  if (u && f) {
    const per = u == "cda" ? (f.cda || (EQ[f.id] || {}).cda || GEN.cda) : u == "cdita" ? (f.cdita || (EQ[f.id] || {}).cdita || ((EQ[f.id] || {}).cda ? EQ[f.id].cda / 3 : 5))
      : u == "porc" ? f.por || GEN.porc : u == "ud" ? 0 : GEN[u];
    if (!per) return { g: null, est: true, why: "Definí el peso de 1 unidad" };
    est = true; why.push(u == "ud" ? "unidad sin peso" : "medida casera ≈ " + Math.round(per) + " g");
    return { g: q * per * mod * (lg && u != "cda" && u != "cdita" ? 1.3 : 1), est, why: why.join(", ") };
  }
  g = f ? DEFQ(f) * mod : null;
  return { g, est: true, why: "sin cantidad: asumí " + Math.round(g || 0) + " g" };
}
function mealOf(t) {
  if (/desayun|breakfast/.test(t)) return "b"; if (/almorc|almuerzo|lunch/.test(t)) return "l";
  if (/\bcen[eo]|cena|dinner|supper/.test(t)) return "d"; if (/snack|merienda|colacion|picote/.test(t)) return "s";
  const h = new Date().getHours(); return h < 11 ? "b" : h < 16 ? "l" : h < 19 ? "s" : "d";
}
// Devuelve {meal, items[]}. Nunca inventa ingredientes: lo no reconocido queda como unknown.
function parseMeal(text) {
  let t = NA(text).replace(/\s+/g, " ").trim(), items = [];
  const meal = mealOf(t);
  XK("r:").map((k) => X(k)).forEach((r) => {
    const n = NA(r.n);
    if (n.length > 3 && t.includes(n)) {
      const i = t.indexOf(n), pre = t.slice(Math.max(0, i - 20), i);
      const q = /\b(medio|media|half)\b/.test(pre) ? 0.5 : (pre.match(/\b(\d+|un|una|dos|tres)\s*(porciones?)?\s*(de)?\s*$/) || [])[1];
      const k = q == null ? 1 : isNaN(q) ? NW[q] || 1 : +q, p = rp(r);
      items.push({ raw: r.n, rec: r.id, n: r.n, q: k, g: 0, p: p.p * k, k: p.k * k, c: p.c * k, f: p.f * k, est: true, why: "Receta guardada; confirmá que fue igual" });
      t = t.replace(n, " ");
    }
  });
  t = t.replace(/^(hoy\s+)?(para\s+)?(desayune|almorce|cene|comi|merende|pique|ate|had|i had|i ate|for (breakfast|lunch|dinner))\b[:,]?/, "").replace(/\b(de|para)\s+(desayuno|almuerzo|cena|merienda)\b[:,]?/g, "");
  t.split(/,|;|\+|\by\b|\band\b|\be\b|\bcon\b|\bwith\b|\bmas\b/).forEach((s0) => {
    const seg = s0.replace(/\bque\b.*$/, "").replace(/\b(de|del|of|la|el|los|las|the|some|un poco de)\b/g, " ").replace(/\s+/g, " ").trim();
    if (!seg || !/[a-z]/.test(seg)) return;
    const hit = findFood(seg), f = hit && food(hit.id);
    if (!f) {
      const clean = seg.replace(/\b(cucharaditas?|cucharadas?|tazas?|punados?|porciones?|platos?|bowls?|\d+([.,]\d+)?|medio|media|half|un|una|uno|dos|tres|cuatro|cinco|generosa|generoso|pequena|pequeno|grande)\b/g, "").replace(/\s+/g, " ").trim();
      if (clean) items.push({ raw: s0.trim(), unk: true, n: clean, g: null, est: true, why: "Unknown ingredient: no figura en tu base" });
      return;
    }
    const r = qty(seg, f);
    items.push({ raw: s0.trim(), id: f.id, n: f.n, g: r.g, est: r.est || !!hit.amb, why: [r.why, hit.amb].filter(Boolean).join(" · ") });
  });
  return { meal, items };
}
const itM = (it) => {
  if (it.rec) return { p: it.p, k: it.k, c: it.c, f: it.f };
  const f = it.id && food(it.id), x = f && it.g > 0 && mk2(f, it.g, "g");
  return x ? { p: x.p, k: x.k, c: x.c, f: x.f } : { p: 0, k: 0, c: 0, f: 0 };
};
function mealCard() {
  const m = V.mp, opts = allF().map((f) => `<option value="${f.id}">${esc(f.n)}</option>`).join("");
  const ms = (v) => `<select data-g=mpm style="font:inherit;height:44px;border-radius:14px;border:0;background:#fdf1ec">${Object.entries(MN).map(([k, n]) => `<option value=${k} ${k == v ? "selected" : ""}>${n}</option>`).join("")}</select>`;
  if (!m) return `<div class=card><b>Describe your meal</b><p class=l>Escribí lo que comiste, en español o inglés. Se interpreta en tu dispositivo, sin servicios externos.</p><textarea id=mpt rows=3 data-g=mpt placeholder="Ej: Almorcé 2 huevos, media palta, una cucharada generosa de hummus y kale con puerro">${esc(V.mpt || "")}</textarea><div class=r><button class=pri data-g=mpgo>Analizar</button></div></div>`;
  const T = m.items.reduce((t, i) => { const v = itM(i); return { p: t.p + v.p, k: t.k + v.k, c: t.c + v.c, f: t.f + v.f }; }, { p: 0, k: 0, c: 0, f: 0 });
  return `<div class=card><b>Revisá antes de guardar</b> ${ms(m.meal)}<p class=l>Se guardará en: ${dm(m.d || today())}</p><p class=n>Texto original: “${esc(m.text)}”</p>${m.items.map((i, j) => { const v = itM(i); return `<div class=pl style="margin-top:8px"><div class=row><div><b>${i.unk ? "Unknown ingredient: " : ""}${esc(i.n)}</b>${i.est ? ' <small style="color:#b3261e">Estimated</small>' : ""}</div><button data-g=mpdel data-i=${j} style="min-height:40px">✕</button></div>${i.why ? `<small>${esc(i.why)}</small><br>` : ""}${i.unk ? `<select data-g=mpres data-i=${j} style="font:inherit;height:44px;border-radius:14px;border:0;background:#fdf1ec;margin-top:6px;width:100%"><option value="">Elegir ingrediente de mi base…</option>${opts}</select><small>No se le asignan valores hasta que lo resuelvas o lo quites.</small>` : i.rec ? `<small>${i.q} porción(es) · ${r1(v.p)} g prot · ${Math.round(v.k)} kcal</small>` : `<div class=row style="margin-top:6px"><input data-g=mpq data-i=${j} inputmode=decimal value="${i.g == null ? "" : r1(i.g)}" placeholder="g" style="font-size:16px"><small>g · ${r1(v.p)} P · ${r1(v.c)} C · ${r1(v.f)} G · ${Math.round(v.k)} kcal</small></div>`}</div>`; }).join("")}${m.edit ? `<select data-g=mpadd style="font:inherit;height:44px;border-radius:14px;border:0;background:#fdf1ec;margin-top:8px;width:100%"><option value="">+ Agregar ingrediente…</option>${opts}</select>` : ""}<p><b>${r1(T.p)} g proteína · ${r1(T.c)} g carbohidratos · ${r1(T.f)} g grasas · ${Math.round(T.k)} kcal</b></p><p class=l>Fibra: sin dato (tu base no la incluye).</p><div class=r><button class=pri data-g=mpsave>Confirm &amp; Save</button><button data-g=mped>Edit ingredients</button><button data-g=mpx>Cancelar</button></div></div>`;
}
function mpSave() {
  const m = V.mp, d = m.d || V.d || today();
  if (m.items.some((i) => i.unk)) return toast("Resolvé o quitá los ingredientes desconocidos");
  if (m.items.some((i) => !i.rec && !(i.g > 0))) return toast("Falta la cantidad de algún ingrediente");
  if (!m.items.length) return toast("No hay ingredientes");
  const n = ND(d);
  m.items.forEach((i) => {
    const e = i.rec ? { i: i.rec, n: i.n, q: i.q, u: "porc", g: 0, p: i.p, k: i.k, c: i.c, f: i.f } : mk2(food(i.id), i.g, "g");
    e.t = m.text; e.e = i.est ? 1 : 0; n[m.meal].push(e);
  });
  XS("n:" + d, n); V.mp = null; V.mpt = ""; toast("Comida guardada");
}
// ---------------- Ciclo: fase, confianza, patrones ----------------
function CP(d) {
  const c = cs(), p = ph(d), l = c.p.filter((x) => x.s <= d).at(-1);
  if (!p || !l) return null;
  let conf = c.r.length >= 6 && c.sd <= 2.5 ? "alta" : c.r.length >= 3 && c.sd <= 5 ? "media" : "baja";
  if (p.n > c.m + c.sd && conf != "baja") conf = "media";
  return { n: p.n, name: p.name, last: l.s, next: addd(l.s, Math.round(c.m)), conf, cyc: c.r.length, sd: c.sd, start: l.s };
}
function linfit(v) { const n = v.length, xm = (n - 1) / 2, ym = AV(v); let a = 0, b = 0; v.forEach((y, i) => { a += (i - xm) * (y - ym); b += (i - xm) ** 2; }); const s = b ? a / b : 0; return (i) => ym + s * (i - xm); }
function groupPat(pts) { // pts [{d,v}] -> {g:{fase:[v]}, n, cyc}
  const g = {}, cy = new Set();
  pts.forEach((x) => { const p = CP(x.d); if (p) { (g[p.name] = g[p.name] || []).push(x.v); cy.add(p.start); } });
  return { g, n: Object.values(g).reduce((s, a) => s + a.length, 0), cyc: cy.size };
}
function perfPat() { // rendimiento relativo a su propia tendencia (quita la mejora normal con el tiempo)
  const KEYS = ["Barbell Hip Thrust", "Hip Thrust", "Bulgarian Split Squat", "Leg Press"], S = {};
  db.s.filter((s) => s.st != "plan").forEach((s) => D[s.day].e.forEach((e, i) => {
    const x = s.ex[i]; if (!KEYS.includes(e[0]) || !x) return; let v = 0;
    x.sets.forEach((a) => { const k = num(a.k), r = num(a.r); if (k > 0 && r > 0) v = Math.max(v, k * (1 + r / 30)); });
    if (v) (S[e[0] + "|" + s.day] = S[e[0] + "|" + s.day] || []).push({ d: s.date, v });
  }));
  const pts = [];
  Object.values(S).forEach((a) => { a.sort((x, y) => (x.d < y.d ? -1 : 1)); if (a.length < 4) return; const f = linfit(a.map((x) => x.v)); a.forEach((x, i) => pts.push({ d: x.d, v: x.v / f(i) })); });
  return groupPat(pts);
}
function enPat() { return groupPat(XK("w:").map((k) => ({ d: k.slice(2), v: X(k).en })).filter((x) => x.v)); }
function patLines() {
  const L = [], f = (P, nm, fmtv) => {
    if (P.n < 10 || P.cyc < 2) { L.push(`${nm}: todavía no hay datos suficientes (${P.n} registros en ${P.cyc} ciclo${P.cyc == 1 ? "" : "s"}; hacen falta ≥10 en ≥2 ciclos).`); return null; }
    const e = Object.entries(P.g).filter(([, a]) => a.length >= 3).map(([k, a]) => [k, AV(a), a.length]).sort((a, b) => b[1] - a[1]);
    if (e.length < 2) { L.push(`${nm}: faltan registros en varias fases para comparar.`); return null; }
    L.push(`${nm}: mayor en fase ${e[0][0]} (${fmtv(e[0][1])}, n=${e[0][2]}) y menor en ${e.at(-1)[0]} (${fmtv(e.at(-1)[1])}, n=${e.at(-1)[2]}). Analizados ${P.cyc} ciclos. Es una asociación en tus datos, no una causa demostrada.`);
    return e[0][0];
  };
  const e = enPat(), p = perfPat();
  const be = f(e, "Energía (1–5)", (v) => r1(v)), bp = f(p, "Rendimiento en Hip Thrust/Búlgara/Prensa vs. tu propia tendencia", (v) => (v >= 1 ? "+" : "") + r1((v - 1) * 100) + "%");
  return { L, be, bp };
}
// ---------------- Contenido educativo (editable) ----------------
const GP = {
  Menstrual: { h: "Estrógeno y progesterona suelen estar bajos.", nd: "Puede haber pérdida de hierro por el sangrado; algunas personas sienten cansancio o dolor, otras no.", nu: "Hierro, vitamina C (ayuda a absorber el hierro vegetal), proteína suficiente, hidratación.", fo: "Lentejas, garbanzos, kale, tofu, huevos, Greek yogurt, limón, tomate y otras verduras.", id: ["Lentejas cocidas con tomate, kale y huevo, con limón", "Bowl de tofu, garbanzos y vegetales con limón", "Omelette con kale y Greek yogurt aparte"], tr: ["Podés espaciar más los entrenamientos si hay dolor, fatiga o poca energía.", "Alternativas suaves: caminata, movilidad, natación o actividad ligera.", "No se asume menos fuerza: si te sentís bien, entrená normal."] },
  Follicular: { h: "El estrógeno tiende a subir.", nd: "Muchas personas notan más energía, aunque no todas.", nu: "Alimentación equilibrada, proteína para recuperación y masa muscular, carbohidratos que acompañen el entrenamiento.", fo: "Huevos, tofu, Greek yogurt, legumbres, papa, avena, variedad de verduras.", id: ["Pancakes de harina de garbanzos y proteína de arveja con yogur", "Bowl de tofu, legumbres y vegetales con papa", "Omelette con queso y verduras"], tr: ["Si tus registros muestran más energía acá, es una buena ventana para sesiones exigentes y progresión de cargas (glúteos y piernas).", "Acercarte al fallo es una opción puntual, solo con buena técnica y recuperación.", "Anotá cargas, reps y cómo te sentís para comprobar si existe un patrón."] },
  Ovulatory: { h: "Pico de LH y ovulación; el momento exacto varía entre ciclos y acá no está confirmado.", nd: "Sin necesidades especiales conocidas más allá de comer completo.", nu: "Comidas completas, proteína suficiente, frutas y verduras variadas, hidratación.", fo: "Huevos, legumbres, frutas, verduras de colores, Greek yogurt.", id: ["Ensalada con garbanzos, huevo, tomate y palta", "Bowl de lentejas, kale y yogur"], tr: ["Mantené la fuerza si tenés buena energía y seguí progresando cuando corresponda.", "Priorizá técnica y control; no hace falta entrenar más fuerte solo por la fase."] },
  Luteal: { h: "Sube la progesterona; antes de menstruar ambas hormonas bajan.", nd: "Puede cambiar el apetito, el sueño o la energía en algunas personas.", nu: "Comidas satisfactorias con carbohidratos, proteína y grasas saludables; magnesio y calcio dentro de una dieta variada. Si hay más hambre, aumentá las porciones.", fo: "Frutos secos, legumbres, tofu, Greek yogurt, avena, papa, banana, chocolate negro.", id: ["Avena con Greek yogurt, nueces y banana", "Papa con lentejas, kale y huevo", "Hummus con verduras y tofu"], tr: ["Observá energía, sueño, apetito y recuperación.", "Si notás más fatiga, ajustá volumen o intensidad; si te sentís bien, mantené.", "Considerá más descanso entre sesiones cuando lo necesites; priorizá sueño y comer suficiente."] },
};
const GDIS = "Contenido educativo y orientativo: ningún alimento regula hormonas ni garantiza rendimiento, y no hay restricción calórica en ninguna fase. Lo que sentís y tu recuperación pesan más que el calendario.";
function guide(d) {
  d = d || today();
  const P = CP(d), w = X("w:" + d) || {}, g = P ? GP[P.name] : null, sy = w.sy || [];
  const ss = db.s.filter((s) => s.st != "plan" && has2(s)).sort(cmp), ls = ss.at(-1), since = ls ? dd(ls.date, d) : null;
  const pt = patLines(), low = w.en <= 2 || w.sl <= 2 || sy.includes("Dolor") || sy.includes("Fatiga"), hi = w.en >= 4 && !(w.sl <= 2);
  const out = { P, phase: P ? `${P.name} (estimada, confianza ${P.conf})` : "Sin datos suficientes para estimar la fase" };
  out.energy = w.en ? `Registraste energía ${w.en}/5 hoy${w.sl ? " y sueño " + w.sl + "/5" : ""}: eso pesa más que la fase.` : pt.be && P && P.name == pt.be ? `En tus registros esta suele ser una fase de mayor energía (${enPat().cyc} ciclos analizados).` : "Todavía no hay patrones personales suficientes; se usan pautas generales.";
  const rot = [..."ABCD"].sort((a, b) => ((db.s.filter((s) => s.day == a && s.st != "plan").sort(cmp).at(-1) || { date: "0" }).date < (db.s.filter((s) => s.day == b && s.st != "plan").sort(cmp).at(-1) || { date: "0" }).date ? -1 : 1))[0];
  out.train = low ? "Hoy podría ser un día de descanso, caminata o movilidad; si entrenás, una sesión más liviana." : since === 0 ? "Ya entrenaste hoy; priorizá recuperación." : since === 1 ? "Entrenaste ayer: podés espaciar un día más si no te sentís recuperada." : hi && P && ["Follicular", "Ovulatory"].includes(P.name) ? `Buen día para una sesión exigente con progresión si te sentís recuperada (sugerencia: rutina ${rot}). El fallo solo puntual y con buena técnica.` : `Podés entrenar con normalidad (rutina que hace más que no hacés: ${rot}) y ajustar según cómo te sientas.`;
  const t = tot(dayAll(d)), goal = GOAL();
  out.nut = (g ? g.nu.split(".")[0] + ". " : "Proteína, carbohidratos y grasas en comidas completas. ") + (dayAll(d).length && new Date().getHours() >= 15 && t.p < goal * 0.6 ? `Hoy llevás ${r1(t.p)} de ${goal} g de proteína. ` : "") + (P && P.name == "Luteal" && sy.includes("Apetito") ? "Si hay más hambre, aumentá las porciones; no hace falta restringir." : "");
  out.listen = "Tu energía, síntomas y recuperación reales tienen prioridad sobre las predicciones del calendario." + (P && P.conf == "baja" ? " La predicción es incierta, así que tomá la fase con cautela." : "");
  return out;
}
const gOff = () => (X("gset") || {}).off;
function gcard() {
  if (gOff()) return `<div class=card><small>Sugerencias desactivadas</small><div class=r><button data-g=gon>Activar</button></div></div>`;
  const G = guide();
  return `<div class=card><b>Today's guidance</b><p><b>Cycle phase:</b> ${G.phase}</p><p class=l>${G.energy}</p><p><b>Training suggestion</b><br>${G.train}</p><p><b>Nutrition suggestion</b><br>${G.nut}</p><p class=n>${G.listen}</p><div class=r><button data-g=gop data-i=nut>Nutrition for your cycle</button><button data-g=gop data-i=tr>Training for your cycle</button></div><div class=r><button data-g=gop data-i=pat>Patrones</button><button data-g=goff>Ocultar</button></div></div>`;
}
function gd() {
  const t = V.t || "nut", P = CP(today()), tb = [["nut", "Nutrition"], ["tr", "Training"], ["pat", "Patrones"]];
  let h = back("Guía del ciclo") + `<div class=wk>${tb.map(([k, n]) => `<button data-g=gop data-i=${k} class="${t == k ? "on" : ""}">${n}</button>`).join("")}</div>`;
  if (P) h += `<div class=card><b>Día ${P.n} · ${P.name}</b> <small>(estimada, no confirmada)</small><p class=l>Última menstruación: ${dm(P.last)} · Próxima estimada: ${sh(P.next)} · Confianza: ${P.conf} (${P.cyc} ciclos, ±${r1(P.sd)} d)</p></div>`;
  else h += `<p class=l>Faltan menstruaciones registradas para estimar la fase.</p>`;
  if (t == "pat") { const pt = patLines(); h += `<h2>Tus patrones</h2><div class=card>${pt.L.map((x) => `<p>${x}</p>`).join("")}<p class=n>RPE y energía pre/post entreno aún no se registran en las sesiones; por ahora se usan energía/sueño diarios y cargas × reps.</p></div>`; }
  else Object.entries(GP).forEach(([k, g]) => {
    const on = P && P.name == k;
    h += `<details ${on ? "open" : ""}><summary><b>${k}</b>${on ? " · tu fase estimada" : ""}</summary>` + (t == "nut" ? `<p><b>Hormonas:</b> ${g.h}</p><p><b>Puede aparecer:</b> ${g.nd}</p><p><b>Tener presente:</b> ${g.nu}</p><p><b>Alimentos vegetarianos:</b> ${g.fo}</p><p><b>Ideas:</b></p>${g.id.map((x) => `<p>• ${x}</p>`).join("")}` : g.tr.map((x) => `<p>• ${x}</p>`).join("") + `<p class=l>Tus rutinas: A glúteos, B torso + core, C piernas + core, D core/brazos/surf. No se cambian cargas ni rutinas automáticamente.</p>`) + `</details>`;
  });
  return h + `<p class=n>${GDIS}</p>`;
}
document.addEventListener("input", (e) => { if (e.target.dataset.g == "mpt") V.mpt = e.target.value; });
document.addEventListener("change", (e) => {
  const t = e.target, a = t.dataset.g, m = V.mp, i = t.dataset.i; if (!a) return;
  if (a == "mpm") m.meal = t.value;
  else if (a == "mpq") m.items[i].g = num(t.value) || null, m.items[i].est = false, m.items[i].why = "Cantidad editada por vos";
  else if (a == "mpres" && t.value) { const f = food(t.value), it = m.items[i], q = qty(NA(it.raw), f); Object.assign(it, { id: f.id, n: f.n, unk: false, g: q.g, est: true, why: "Elegido por vos; " + q.why }); }
  else if (a == "mpadd" && t.value) { const f = food(t.value); m.items.push({ raw: f.n, id: f.id, n: f.n, g: DEFQ(f), est: true, why: "Agregado por vos; cantidad de ejemplo, editala" }); }
  else return;
  render();
});
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-g]"); if (!t || /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
  const a = t.dataset.g, i = t.dataset.i;
  if (a == "mpgo") { const x = ($("#mpt").value || "").trim(); if (!x) return toast("Escribí qué comiste"); V.mpt = x; const r = parseMeal(x); V.mp = { text: x, meal: r.meal, items: r.items, d: V.d || today() }; if (!r.items.length) toast("No se reconoció nada"); }
  else if (a == "mpdel") V.mp.items.splice(i, 1);
  else if (a == "mped") V.mp.edit = !V.mp.edit;
  else if (a == "mpx") V.mp = null;
  else if (a == "mpsave") mpSave();
  else if (a == "gop") V = { p: "gd", t: i };
  else if (a == "goff") XS("gset", { off: 1 });
  else if (a == "gon") XS("gset", { off: 0 });
  else return;
  render();
});
// ---------------- Navegación por fechas + calendario (Comidas y Ciclo) ----------------
// k: "n" = Comidas (V.d) · "c" = Ciclo, día elegido (V.cd) · "w" = registro diario (V.wd)
const dcur = (k) => (k == "n" ? V.d : k == "c" ? V.cd : k == "t" ? V.hd : V.wd) || today();
function setD(k, d) {
  if (!d) return;
  if (k == "n") { V.d = d; V.m = null; V.sel = null; }
  else if (k == "c") V.cd = d;
  else if (k == "t") V.hd = d;
  else { V.wd = d; V.wf = Object.assign({}, X("w:" + d)); }
}
const dlab = (d) => { const t = today(), r = d == t ? "Hoy" : d == addd(t, -1) ? "Ayer" : d == addd(t, 1) ? "Mañana" : d < t ? "Fecha pasada" : "Fecha futura"; return `<b>${fmt(d, { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</b> <small>· ${r}</small>`; };
function dnav(k) {
  const d = dcur(k), a = `data-k=${k}`;
  return `<div class=row style="margin-bottom:8px"><button data-g=dprev ${a}>‹</button><input type=date value=${d} data-g=dsel ${a} style="font-size:16px;text-align:center"><button data-g=dnext ${a}>›</button></div><p style="margin:4px 0 8px">${dlab(d)}</p><div class=r><button data-g=dtoday ${a}>Hoy</button><button data-g=dcal ${a}>📅 Calendario</button></div>` + (V.calo ? calHTML(k) : "");
}
const cEnd = (p) => (p.e ? p.e : p.bd ? addd(p.s, p.bd - 1) : p.s);
const perOf = (d) => XK("c:").map((x) => X(x)).find((p) => p.s <= d && d <= cEnd(p));
function calHTML(k) {
  const cur = dcur(k), ym = V.cm || cur.slice(0, 7), [y, m] = ym.split("-").map(Number), off = (new Date(y, m - 1, 1).getDay() + 6) % 7, n = new Date(y, m, 0).getDate(), t = today();
  const PC = { Menstrual: "#fdeee8", Follicular: "#fbf5df", Ovulatory: "#e9f5ee", Luteal: "#efeafa" };
  let h = `<div class=card><div class=row><button data-g=cprev>‹</button><b style="text-align:center">${fmt(ym + "-01", { month: "long", year: "numeric" })}</b><button data-g=cnext>›</button></div><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:4px;margin-top:8px;text-align:center"><small>L</small><small>M</small><small>X</small><small>J</small><small>V</small><small>S</small><small>D</small>${"<span></span>".repeat(off)}`;
  for (let i = 1; i <= n; i++) {
    const d = ym + "-" + pad(i), fut = d > t;
    let bg = "#fff", fg = "inherit", mk = "";
    if (k == "n" || k == "t") { if (k == "n" ? dayAll(d).length : db.s.some((s) => s.date == d && s.st != "plan")) { bg = "var(--ac)"; fg = "#fff"; } else if (k == "t" && db.s.some((s) => s.date == d)) bg = "var(--tint)"; }
    else {
      const p = ph(d); if (p) bg = PC[p.name];
      if (perOf(d)) { bg = "var(--ac)"; fg = "#fff"; }
      if (X("w:" + d)) mk = "•";
    }
    h += `<button data-g=dpick data-k=${k} data-i=${d} style="min-height:42px;padding:0;border-radius:12px;background:${bg};color:${fg};opacity:${fut ? 0.6 : 1};border:${d == cur ? "2px solid var(--ink)" : d == t ? "2px solid var(--ac)" : "1px dashed " + (fut ? "var(--mut)" : "transparent")}">${i}<br><small style="color:inherit">${mk}</small></button>`;
  }
  return h + `</div><p class=n>${k == "n" ? "Naranja: días con comidas registradas. Borde discontinuo: futuro." : "Naranja: menstruación registrada · colores: fase estimada · •: registro diario · borde discontinuo y tenue: predicción futura."}</p></div>`;
}
const stamp = (o, old) => { if (old) { if (old.ca) o.ca = old.ca; o.ea = today(); } else o.ca = today(); return o; };
const origin = (r, d) => !r ? "" : r.ca && r.ca > d ? `Añadido retroactivamente el ${dm(r.ca)}` : r.ea && r.ea > d ? `Corregido el ${dm(r.ea)}` : "Registro original";
function cdayPanel() {
  const d = V.cd || today(), P = ph(d), w = X("w:" + d), p = perOf(d), fut = d > today();
  const prev = XK("c:").map((x) => X(x)).filter((x) => x.s <= d).sort((a, b) => (a.s < b.s ? 1 : -1))[0];
  const fl = w && w.fl ? ` · sangrado: ${w.fl}` : "";
  return `<div class=card><b>Este día</b>${p ? `<p>🩸 Menstruación ${p.e || p.bd ? "registrada" : "(solo inicio registrado)"}: ${dm(p.s)}${p.e ? " → " + dm(p.e) : ""}${p.ea && p.ea > p.s ? `<br><small>Corregida el ${dm(p.ea)}</small>` : p.ca && p.ca > p.s ? `<br><small>Añadida retroactivamente el ${dm(p.ca)}</small>` : ""}</p>` : ""}<p>${P ? `Fase <b>${P.name}</b> · día ${P.n} <small>(${fut ? "predicción futura" : "estimada por calendario, no confirmada"})</small>` : "<span class=l>Sin fase estimada para esta fecha.</span>"}</p>${w ? `<p>Registro diario${fl}${w.en ? " · energía " + w.en + "/5" : ""}${w.sl ? " · sueño " + w.sl + "/5" : ""}${(w.sy || []).length ? "<br>Síntomas: " + w.sy.join(", ") : ""}${w.nt ? "<br>Notas: " + esc(w.nt) : ""}<br><small>${origin(w, d)}</small></p>` : `<p class=l>Sin registro diario este día.</p>`}<div class=r><button class=pri data-g=cdlog>${w ? "Editar registro" : "Crear registro"}</button></div><div class=r><button data-g=cds>Inicio de menstruación aquí</button>${prev && d >= prev.s ? `<button data-g=cde>Fin de menstruación aquí</button>` : ""}</div></div>`;
}
document.addEventListener("change", (e) => { const t = e.target; if (t.dataset.g == "dsel" && t.value) { setD(t.dataset.k, t.value); render(); } });
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-g]"); if (!t || /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
  const a = t.dataset.g, k = t.dataset.k, d = V.cd || today();
  if (a == "dprev") setD(k, addd(dcur(k), -1));
  else if (a == "dnext") setD(k, addd(dcur(k), 1));
  else if (a == "dtoday") setD(k, today());
  else if (a == "dcal") { V.calo = !V.calo; V.cm = dcur(k).slice(0, 7); }
  else if (a == "cprev" || a == "cnext") { const [y, m] = V.cm.split("-").map(Number), z = new Date(y, m - 1 + (a == "cnext" ? 1 : -1), 1); V.cm = z.getFullYear() + "-" + pad(z.getMonth() + 1); }
  else if (a == "dpick") { setD(k, t.dataset.i); V.calo = false; }
  else if (a == "cdlog") V = { p: "cyc", v: "wl", wd: d, cd: d, wf: Object.assign({}, X("w:" + d)) };
  else if (a == "cds") {
    if (d > today()) return toast("No se puede registrar un inicio en el futuro");
    if (X("c:" + d)) return toast("Ya hay una menstruación que empieza ese día");
    XS("c:" + d, { id: d, s: d, e: "", bd: "", fl: "", n: "", ca: today() }); toast("Inicio registrado");
  } else if (a == "cde") {
    const p = XK("c:").map((x) => X(x)).filter((x) => x.s <= d).sort((a, b) => (a.s < b.s ? 1 : -1))[0];
    if (!p || d < p.s) return toast("El fin no puede ser anterior al inicio");
    XS("c:" + p.id, { ...p, e: d, bd: dd(p.s, d) + 1, ea: today() }); toast("Fin registrado");
  } else return;
  render();
});
// ---------------- Arquitectura: Inicio (dashboard), subnavegación de Training, resúmenes ----------------
const trnav = (c) => `<div class=wk style="margin-bottom:10px">${[["tr", "Workouts"], ["hist", "History"], ["prog", "Progress"]].map(([k, n]) => `<button data-a=nav data-p=${k} class="${c == k ? "on" : ""}" style="min-height:38px;font-size:15px">${n}</button>`).join("")}</div>`;
const navOn = (k) => k == "tr" ? ["tr", "hist", "prog", "exv", "xs"].includes(V.p) : k == "cyc" ? ["cyc", "gd"].includes(V.p) : k == "home" ? ["home", "body"].includes(V.p) : V.p == k;
const svol = (s) => { let v = 0; D[s.day].e.forEach((e, i) => { const x = s.ex[i]; if (!x || !U[e[1]][0]) return; x.sets.forEach((a) => { const k = num(a.k), r = num(a.r); if (k > 0 && r > 0) v += k * r; }); }); return Math.round(v); };
const doneS = () => db.s.filter((s) => s.st != "plan").sort(cmp);
const bins = () => `<h2>Insights personales</h2><div class=card><b>Energía (1–5) por fase estimada</b>${grp(XK("w:").map((k) => ({ d: k.slice(2), v: X(k).en })).filter((x) => x.v))}<b>Proteína (g) por fase estimada</b>${grp(WSall())}<p class=n>Son asociaciones en tus propios datos, no causas. Las fases son estimaciones por calendario y no reemplazan lo que sentís.</p></div>`;
// History: filtros por rutina y fecha (V.hf, V.hd)
const histS = () => db.s.filter((s) => (!V.hf || s.day == V.hf) && (!V.hd || s.date == V.hd));
const histTools = () => `<div class=wk>${["", ..."ABCD"].map((k) => `<button data-g=hf data-i="${k}" class="${(V.hf || "") == k ? "on" : ""}" style="min-height:38px">${k || "Todas"}</button>`).join("")}</div><div class=r><button data-g=hcal data-k=t>📅 Calendario</button>${V.hd ? `<button data-g=hclr>Día ${dm(V.hd)} ✕</button>` : ""}</div>${V.calo ? calHTML("t") : ""}`;
function progExtra() {
  const g = {}; doneS().forEach((s) => { const w = mon(s.date); (g[w] = g[w] || { n: 0, v: 0 }); g[w].n++; g[w].v += svol(s); });
  const ws = Object.keys(g).sort().slice(-8);
  if (!ws.length) return "";
  return `<h2>Volumen semanal (kg × reps)</h2>${chart(ws.map((w) => ({ d: w, v: g[w].v })))}<h2>Comparación entre semanas</h2><div class=card><table>${ws.slice().reverse().map((w, i, a) => { const p = a[i + 1]; return `<tr><td>${sh(w)}</td><td>${g[w].n} sesión(es)</td><td>${g[w].v} kg${p ? ` <small>(${g[w].v - g[p].v >= 0 ? "+" : ""}${g[w].v - g[p].v})</small>` : ""}</td></tr>`; }).join("")}</table><p class=n>Estadísticas: ${doneS().length} sesiones en total · ${Object.keys(g).length} semanas con registros. Solo suma ejercicios con peso.</p></div>`;
}
function nutM() {
  const ym = V.mm || today().slice(0, 7), [y, m] = ym.split("-").map(Number), n = new Date(y, m, 0).getDate(), a = [];
  for (let i = 1; i <= n; i++) { const d = ym + "-" + pad(i), al = dayAll(d); if (al.length) a.push({ d, ...tot(al) }); }
  const gl = GOAL();
  return back("Comidas", "Resumen mensual") + tabs([["day", "Día"], ["wk", "Semana"], ["fd", "Alimentos"]], "mo", "ntab") + `<div class=row><button data-g=mprev>‹</button><b style="text-align:center">${fmt(ym + "-01", { month: "long", year: "numeric" })}</b><button data-g=mnext>›</button></div>` + (a.length ? `<div class=card><small>Promedio diario de proteína (${a.length} día${a.length > 1 ? "s" : ""} registrado${a.length > 1 ? "s" : ""})</small><div style="font-size:34px;font-weight:800">${r1(AV(a.map((x) => x.p)))} g</div><p class=l>Objetivo (${gl} g) alcanzado ${a.filter((x) => x.p >= gl).length} de ${a.length} días · Calorías promedio ${Math.round(AV(a.map((x) => x.k)))} kcal · ${r1(AV(a.map((x) => x.c)))} g C · ${r1(AV(a.map((x) => x.f)))} g G</p></div>` + chart(a.map((x) => ({ d: x.d, v: r1(x.p) }))) + `<p class=n>Solo cuentan los días con registros.</p>` : "<p class=l>No hay días registrados en este mes.</p>") + bins();
}
function insights(t) {
  const L = [], done = doneS(), ls = done.at(-1), w = X("w:" + t) || {}, tt = tot(dayAll(t)), g = GOAL(), sy = w.sy || [];
  if (ls) { const ds = dd(ls.date, t), nm = { A: "glúteos", B: "torso y core", C: "piernas y core", D: "core y brazos" }[ls.day];
    if (ds == 0) L.push(`Hoy ya registraste el Día ${ls.day} (${nm}).`);
    else if (ds == 1) L.push(`Ayer hiciste el Día ${ls.day} (${nm})${/[AC]/.test(ls.day) ? ": considerá la recuperación antes de otra sesión intensa de piernas/glúteos" : ""}.`);
    else if (ds >= 7) L.push(`Pasaron ${ds} días desde tu último entrenamiento registrado (Día ${ls.day}, ${dm(ls.date)}).`); }
  const pl = db.s.filter((s) => s.st == "plan").sort(cmp)[0]; if (pl) L.push(`Tenés planificado el Día ${pl.day} para ${lg(pl.date)}.`);
  if (dayAll(t).length) L.push(tt.p >= g ? `Objetivo de proteína alcanzado: ${r1(tt.p)} de ${g} g.` : `Llevás ${r1(tt.p)} g de proteína; faltan ${r1(g - tt.p)} g para tu objetivo de ${g} g.`);
  else { const ld = XK("n:").map((k) => k.slice(2)).filter((d) => d < t && dayAll(d).length).sort().at(-1); if (ld && dd(ld, t) >= 3) L.push(`Hace ${dd(ld, t)} días que no registrás comidas (último: ${dm(ld)}).`); }
  if (w.en <= 2 || sy.length) L.push(`Hoy registraste ${w.en ? "energía " + w.en + "/5" : ""}${w.en && sy.length ? " y " : ""}${sy.length ? "síntomas (" + sy.join(", ") + ")" : ""}: priorizá recuperación y entrená solo si te sentís bien.`);
  return L;
}
function dash() {
  const t = today(), P = CP(t), w = X("w:" + t), g = GOAL(), tt = tot(dayAll(t)), done = doneS(), ls = done.at(-1), w0 = mon(t), wn = done.filter((s) => mon(s.date) == w0), pw = done.filter((s) => mon(s.date) == addd(w0, -7));
  const wa = WS(w0), we = XK("w:").filter((k) => mon(k.slice(2)) == w0).map((k) => X(k)), ens = we.map((x) => x.en).filter(Boolean);
  const sc = {}; we.forEach((x) => (x.sy || []).forEach((s) => (sc[s] = (sc[s] || 0) + 1)));
  const rot = [..."ABCD"].sort((a, b) => ((done.filter((s) => s.day == a).at(-1) || { date: "0" }).date < (done.filter((s) => s.day == b).at(-1) || { date: "0" }).date ? -1 : 1))[0];
  const I = insights(t), pt = patLines(), v1 = wn.reduce((s, x) => s + svol(x), 0), v0 = pw.reduce((s, x) => s + svol(x), 0), nx = db.s.filter((s) => s.st == "plan").sort(cmp)[0];
  const row = (a, b) => `<p style="margin:6px 0"><small>${a}</small><br>${b}</p>`;
  return `<small>${fmt(t, { weekday: "long", day: "numeric", month: "long" })}</small><h1>Inicio</h1><small id=sy>${syncLine()}</small>` +
    (db.d ? `<div class=card style="margin-top:12px"><b>Sesión en curso · Día ${db.d.day}</b><div class=r><button class=pri data-a=resume>Retomar</button><button data-a=disc>Descartar</button></div></div>` : "") +
    `<h2>Hoy</h2><div class=card>${row("Ciclo", P ? `Día ${P.n} · fase ${P.name} <small>(estimada, confianza ${P.conf})</small>` : "<span class=l>Sin datos suficientes para estimar</span>")}${row("Alimentación", `${r1(tt.p)} / ${g} g de proteína${bar(tt.p, g)}${dayAll(t).length ? "" : "<small>Nada registrado hoy</small>"}`)}${row("Entrenamiento", `${ls ? "Último: " + lg(ls.date) + " · Día " + ls.day : "Sin sesiones registradas"}<br>Próxima: ${nx ? "Día " + nx.day + " (planificada, " + sh(nx.date) + ")" : "Día " + rot + " <small>(sugerida: la que hace más que no hacés)</small>"}`)}${row("Registro de hoy", w ? `${w.en ? "energía " + w.en + "/5 " : ""}${w.sl ? "· sueño " + w.sl + "/5 " : ""}${(w.sy || []).length ? "· " + w.sy.join(", ") : ""}` || "registrado" : "<span class=l>Sin registro</span>")}<div class=r><button data-a=nav data-p=tr>Training</button><button data-x=wl>Registrar hoy</button></div></div>` +
    `<h2>Insights del día</h2>${gcard()}<div class=card>${I.length ? I.map((x) => `<p style="margin:6px 0">• ${x}</p>`).join("") : "<p class=l>Todavía no hay datos suficientes para sugerencias contextuales.</p>"}</div>` +
    `<h2>Esta semana</h2><div class=card><b>Training</b><p class=l>${wn.length} entrenamiento(s) · ${[..."ABCD"].map((k) => k + "×" + wn.filter((s) => s.day == k).length).join("  ")}${pw.length ? ` · volumen ${v1} kg vs ${v0} kg la semana anterior` : ""}</p><b>Nutrition</b><p class=l>${wa.length ? `Proteína promedio ${r1(AV(wa.map((x) => x.p)))} g · objetivo alcanzado ${wa.filter((x) => x.p >= g).length} de ${wa.length} días · ${wa.length}/7 días registrados` : "Sin comidas registradas esta semana"}</p><b>Cycle &amp; wellbeing</b><p class=l>${P ? "Fase estimada: " + P.name : "Fase sin datos"}${ens.length ? " · energía promedio " + r1(AV(ens)) + "/5 (" + ens.length + " registros)" : " · sin registros de energía"}${Object.keys(sc).length ? " · síntomas: " + Object.entries(sc).map(([k, v]) => k + " ×" + v).join(", ") : ""}</p></div>` +
    `<h2>Personal insights</h2><div class=card>${pt.L.map((x) => `<p style="margin:6px 0">${x}</p>`).join("")}<p class=n>Asociaciones, no causas. Las fases son predicciones, no datos medidos.</p></div>`;
}
document.addEventListener("change", () => {});
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-g]"); if (!t || /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
  const a = t.dataset.g;
  if (a == "hf") V.hf = t.dataset.i;
  else if (a == "hclr") V.hd = "";
  else if (a == "hcal") { V.calo = !V.calo; V.cm = (V.hd || today()).slice(0, 7); }
  else if (a == "mprev" || a == "mnext") { const [y, m] = (V.mm || today().slice(0, 7)).split("-").map(Number), z = new Date(y, m - 1 + (a == "mnext" ? 1 : -1), 1); V.mm = z.getFullYear() + "-" + pad(z.getMonth() + 1); }
  else return;
  render();
});
// ---------------- Texto editable bajo el título de cada ejercicio (override por rutina, sincronizado vía db.x) ----------------
const ovk = (d, i) => "ov:" + d + ":" + i;
const ov = (d, i, df) => esc((X(ovk(d, i)) || {}).t || df);
const ovp = (d, i, wk) => ((X(ovk(d, i)) || {}).p || {})[wk] || "";
function oedit(d, i, e) {
  const o = X(ovk(d, i)) || {}, wk = W && W.wk;
  return `<div class=pl style="margin:6px 0"><p class=l>Texto bajo el título</p><textarea id=ov_t rows=2>${esc(o.t || e[3])}</textarea>${wk ? `<p class=l>Plan S${wk}</p><textarea id=ov_p rows=3>${esc(ovp(d, i, wk) || e[5][wk - 1] || "")}</textarea>` : ""}<div class=r><button class=pri data-g=osave data-i=${i}>Guardar texto</button><button data-g=ores data-i=${i}>Restaurar original</button><button data-g=ox>Cerrar</button></div><p class=n>Cambia solo el texto de la rutina; no toca tus resultados.</p></div>`;
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-g]"); if (!t || /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
  const a = t.dataset.g, i = +t.dataset.i;
  if (a == "oedit") V.oe = V.oe === i ? null : i;
  else if (a == "osave") {
    const k = ovk(W.day, i), o = Object.assign({}, X(k) || {}), tx = $("#ov_t").value.trim();
    o.t = tx; if (W.wk && $("#ov_p")) o.p = Object.assign({}, o.p, { [W.wk]: $("#ov_p").value.trim() });
    XS(k, o); V.oe = null;
  } else if (a == "ores") { XD(ovk(W.day, i)); V.oe = null; }
  else if (a == "ox") V.oe = null;
  else return;
  render();
});
