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
  db.s.filter((s) => s.st != "plan").forEach((s) => RE(s).forEach((e, i) => {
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
  [["sl", "Sueño"], ["tl", "Tolerancia emocional"], ["lb", "Libido"]].forEach(([k, n]) => f(metPat(k), n + " (1–5)", (v) => r1(v)));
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
  const rot = DAYS().sort((a, b) => ((db.s.filter((s) => s.day == a && s.st != "plan").sort(cmp).at(-1) || { date: "0" }).date < (db.s.filter((s) => s.day == b && s.st != "plan").sort(cmp).at(-1) || { date: "0" }).date ? -1 : 1))[0];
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
const navOn = (k) => k == "tr" ? ["tr", "hist", "prog", "exv", "xs", "lib", "rm", "re"].includes(V.p) : k == "cyc" ? ["cyc", "gd"].includes(V.p) : k == "home" ? ["home", "body"].includes(V.p) : V.p == k;
const svol = (s) => { let v = 0; RE(s).forEach((e, i) => { const x = s.ex[i]; if (!x || !U[e[1]][0]) return; x.sets.forEach((a) => { const k = num(a.k), r = num(a.r); if (k > 0 && r > 0) v += k * r; }); }); return Math.round(v); };
const doneS = () => db.s.filter((s) => s.st != "plan").sort(cmp);
const bins = () => `<h2>Insights personales</h2><div class=card><b>Energía (1–5) por fase estimada</b>${grp(XK("w:").map((k) => ({ d: k.slice(2), v: X(k).en })).filter((x) => x.v))}<b>Sueño (1–5) por fase estimada</b>${grp(XK("w:").map((k) => ({ d: k.slice(2), v: X(k).sl })).filter((x) => x.v))}<b>Tolerancia (1–5) por fase estimada</b>${grp(XK("w:").map((k) => ({ d: k.slice(2), v: X(k).tl })).filter((x) => x.v))}<b>Libido (1–5) por fase estimada</b>${grp(XK("w:").map((k) => ({ d: k.slice(2), v: X(k).lb })).filter((x) => x.v))}<b>Proteína (g) por fase estimada</b>${grp(WSall())}${relTable()}<p class=n>Son asociaciones en tus propios datos, no causas. Las fases son estimaciones por calendario y no reemplazan lo que sentís.</p></div>`;
// History: filtros por rutina y fecha (V.hf, V.hd)
const histS = () => db.s.filter((s) => (!V.hf || s.day == V.hf) && (!V.hd || s.date == V.hd));
const histTools = () => `<div class=wk>${["", ...DAYS()].map((k) => `<button data-g=hf data-i="${k}" class="${(V.hf || "") == k ? "on" : ""}" style="min-height:38px">${k || "Todas"}</button>`).join("")}</div><div class=r><button data-g=hcal data-k=t>📅 Calendario</button>${V.hd ? `<button data-g=hclr>Día ${dm(V.hd)} ✕</button>` : ""}</div>${V.calo ? calHTML("t") : ""}`;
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
  const rot = DAYS().sort((a, b) => ((done.filter((s) => s.day == a).at(-1) || { date: "0" }).date < (done.filter((s) => s.day == b).at(-1) || { date: "0" }).date ? -1 : 1))[0];
  const I = insights(t), pt = patLines(), v1 = wn.reduce((s, x) => s + svol(x), 0), v0 = pw.reduce((s, x) => s + svol(x), 0), nx = db.s.filter((s) => s.st == "plan").sort(cmp)[0];
  const row = (a, b) => `<p style="margin:6px 0"><small>${a}</small><br>${b}</p>`;
  return `<small>${fmt(t, { weekday: "long", day: "numeric", month: "long" })}</small><h1>Inicio</h1><small id=sy>${syncLine()}</small>` +
    (db.d ? `<div class=card style="margin-top:12px"><b>Sesión en curso · Día ${db.d.day}</b><div class=r><button class=pri data-a=resume>Retomar</button><button data-a=disc>Descartar</button></div></div>` : "") +
    ciCard() + `<h2>Hoy</h2><div class=card>${row("Ciclo", P ? `Día ${P.n} · fase ${P.name} <small>(estimada, confianza ${P.conf})</small>` : "<span class=l>Sin datos suficientes para estimar</span>")}${row("Alimentación", `${r1(tt.p)} / ${g} g de proteína${bar(tt.p, g)}${dayAll(t).length ? "" : "<small>Nada registrado hoy</small>"}`)}${row("Entrenamiento", `${ls ? "Último: " + lg(ls.date) + " · Día " + ls.day : "Sin sesiones registradas"}<br>Próxima: ${nx ? "Día " + nx.day + " (planificada, " + sh(nx.date) + ")" : "Día " + rot + " <small>(sugerida: la que hace más que no hacés)</small>"}`)}${row("Registro de hoy", w ? `${w.en ? "energía " + w.en + "/5 " : ""}${w.sl ? "· sueño " + w.sl + "/5 " : ""}${w.tl ? "· tolerancia " + w.tl + "/5 " : ""}${w.lb ? "· libido " + w.lb + "/5 " : ""}${(w.sy || []).length ? "· " + w.sy.join(", ") : ""}` || "registrado" : "<span class=l>Sin registro</span>")}<div class=r><button data-a=nav data-p=tr>Training</button><button data-x=wl>Registrar hoy</button></div></div>` +
    `<h2>Insights del día</h2>${gcard()}<div class=card>${I.length ? I.map((x) => `<p style="margin:6px 0">• ${x}</p>`).join("") : "<p class=l>Todavía no hay datos suficientes para sugerencias contextuales.</p>"}</div>` +
    `<h2>Esta semana</h2><div class=card><b>Training</b><p class=l>${wn.length} entrenamiento(s) · ${DAYS().map((k) => k + "×" + wn.filter((s) => s.day == k).length).join("  ")}${pw.length ? ` · volumen ${v1} kg vs ${v0} kg la semana anterior` : ""}</p><b>Nutrition</b><p class=l>${wa.length ? `Proteína promedio ${r1(AV(wa.map((x) => x.p)))} g · objetivo alcanzado ${wa.filter((x) => x.p >= g).length} de ${wa.length} días · ${wa.length}/7 días registrados` : "Sin comidas registradas esta semana"}</p><b>Cycle &amp; wellbeing</b><p class=l>${P ? "Fase estimada: " + P.name : "Fase sin datos"}${ens.length ? " · energía promedio " + r1(AV(ens)) + "/5 (" + ens.length + " registros)" : " · sin registros de energía"}${Object.keys(sc).length ? " · síntomas: " + Object.entries(sc).map(([k, v]) => k + " ×" + v).join(", ") : ""}</p></div>` +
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
const ovk = (d, i) => "ov:" + d + ":" + NK(WE()[i][0]);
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
// ================= Rutinas editables, biblioteca de ejercicios =================
// Base D = inmutable. Rutina global editada: X("rt:<día>") {t,desc,e}. Rutinas nuevas: ids en X("rl"). Biblioteca (metadatos): X("lib:<nombre>").
// Cada sesión con rutina modificada guarda su copia en s.rt: el historial nunca depende de la rutina global.
// Entrada de ejercicio: [nombre, modo, series, objetivo, instrucciones, plan[], planSeries|null, descanso, peso]
const NK = (s) => NA(s).replace(/\s+/g, " ").trim(), cl = (x) => JSON.parse(JSON.stringify(x));
const plE = (day, i, w, e) => (e && e[6] !== undefined ? (w && e[6] && e[6][w - 1]) || null : pl(day, i, w));
const CL = () => X("rl") || [], DAYS = () => [..."ABCD", ...CL()];
const R = (d) => { const o = X("rt:" + d) || {}, b = D[d] || {}; return { t: o.t || b.t || d, e: o.e || b.e || [], desc: o.desc || "" }; };
const ER = (d) => R(d).e, RE = (s) => s.rt || (D[s.day] ? D[s.day].e : R(s.day).e), WE = () => W.rt || ER(W.day);
const snap = (d) => ER(d).map((e, i) => { const c = cl(e); if (c[6] === undefined) c[6] = (PL[d] && PL[d][i]) || null; return c; });
const exMeta = (e) => `${e[8] ? " · objetivo " + esc(e[8]) : ""}${e[7] ? " · descanso " + esc(e[7]) : ""}`;
const GRP = [["Core", /plank|core|crunch|anti-|dead bug|bird dog|hollow|pallof|abs\b|oblic|russian|woodchop/], ["Glúteos y piernas", /hip thrust|glute|deadlift|squat|lunge|leg |calf|step|bridge|abduct|kickback|split/], ["Espalda", /\brow|pulldown|pull-?up|lat |face pull|back ext/], ["Pecho", /chest|bench|push-?up|fly\b/], ["Hombros", /shoulder|lateral raise|overhead|arnold/], ["Brazos", /curl|tricep|bicep|extension|dip/]];
const EQP = [["Barra", /barbell/], ["Mancuernas", /dumbbell|\bdb\b/], ["Polea", /cable|pulley/], ["Máquina", /machine|leg press|smith/], ["Banda", /band/], ["Peso corporal", /plank|push-?up|bodyweight|bridge|dead bug/]];
const TP = { kr: "Fuerza (kg × reps)", r: "Repeticiones", kt: "Carga × tiempo", t: "Isométrico (tiempo)" };
const infer = (L, n) => (L.find(([, r]) => r.test(n.toLowerCase())) || [])[0];
function LIB() {
  const L = {}, add = (e, s) => { const k = NK(e[0]), o = (L[k] = L[k] || { k, n: e[0], ref: e, src: new Set() }); if (s) o.src.add(s); };
  Object.keys(D).forEach((d) => D[d].e.forEach((e) => add(e)));
  DAYS().forEach((d) => ER(d).forEach((e) => add(e, d)));
  db.s.forEach((s) => s.rt && s.rt.forEach((e) => add(e)));
  XK("lib:").forEach((k) => { const m = X(k), kk = NK(m.n); L[kk] = L[kk] || { k: kk, n: m.n, ref: [m.n, m.m || "kr", m.s || 3, m.sub || "", m.ins || "", [], null], src: new Set() }; L[kk].meta = m; });
  Object.values(L).forEach((o) => { const m = o.meta || {}, r = o.ref; o.g = m.g || infer(GRP, o.n) || "Otro"; o.q = m.q || infer(EQP, o.n) || "Sin equipo"; o.m = m.m || r[1]; o.s = m.s || r[2]; o.sub = m.sub || r[3]; o.ins = m.ins || r[4]; o.src = [...o.src]; });
  return L;
}
const newE = (o) => [o.n, o.m, o.s, o.sub || `${o.s} series`, o.ins || "", [], null];
const libE = (nm) => (LIB()[NK(nm)] || { ref: [nm, "kr", 3, "", "", []] }).ref;
function progList() {
  const seen = new Set(), L = LIB();
  let h = DAYS().map((k) => `<h2>Día ${k} · ${esc(R(k).t)}</h2>` + R(k).e.map((e, i) => { seen.add(NK(e[0])); return `<button class=hi data-a=exv data-d=${k} data-i=${i} data-n="${esc(e[0])}">${esc(e[0])}</button>`; }).join("")).join("");
  const ot = Object.values(L).filter((o) => !seen.has(o.k) && db.s.some((s) => s.rt && s.rt.some((e) => NK(e[0]) == o.k)));
  return h + (ot.length ? `<h2>Otros ejercicios con historial</h2>` + ot.map((o) => `<button class=hi data-a=exv data-d=A data-i=0 data-n="${esc(o.n)}">${esc(o.n)}</button>`).join("") : "");
}
function exv() {
  const nm = V.n || ER(V.d)[V.i][0], hit = [];
  db.s.forEach((s) => { if (s.st == "plan") return; const j = RE(s).findIndex((x) => NK(x[0]) == NK(nm)); if (j >= 0 && s.ex[j] && s.ex[j].sets.some(has)) hit.push({ s, x: s.ex[j], e: RE(s)[j] }); });
  hit.sort((a, b) => cmp(a.s, b.s));
  const e = (hit.at(-1) || {}).e || libE(nm), m = e[1], mk = (f) => hit.map((h) => ({ d: h.s.date, v: Math.max(0, ...h.x.sets.map((a) => num(a[f]) || 0)) }));
  return `<header><button data-a=pback>‹</button><div><b>${esc(nm)}</b><small>${esc(e[3] || "")}</small></div></header><h2>Planificación (PDF)</h2>${(e[5] || []).length ? e[5].map((h) => `<p class=n>${h}</p>`).join("") : "<p class=l>Sin planificación cargada.</p>"}` +
    (hit.length ? (U[m][0] ? "<h2>Peso máximo (kg)</h2>" + chart(mk("k")) + "<h2>Repeticiones (mejor serie)</h2>" : "<h2>Mejor serie (" + U[m][1] + ")</h2>") + chart(mk("r")) + "<h2>Plan vs. real</h2><table>" + hit.slice().reverse().map((h) => `<tr><td>${sh(h.s.date)}<br><small>${h.s.wk ? "S" + h.s.wk : ""} · Día ${h.s.day}</small></td><td><small>Plan: ${(h.s.wk && (h.e[5] || [])[h.s.wk - 1]) || "–"}</small><br>Real: ${sum(h.x, h.e[1])}</td></tr>`).join("") + "</table>" : "<p class=l>Sin registros todavía. Completá este ejercicio en un entrenamiento para ver su evolución.</p>");
}
// ---- operaciones sobre la lista de ejercicios (sesión W o editor de rutina V.re) ----
const exArr = () => Object.keys(W.ex).sort((a, b) => a - b).map((k) => W.ex[k]);
const newX = (e) => ({ done: 0, sets: Array.from({ length: e[2] || 3 }, () => ({ k: "", r: "", ok: 0 })) });
const tgt = () => (W ? (W.rt = W.rt || snap(W.day)) : V.re.e);
function mutate(op, i, arg) {
  const E = tgt(), XA = W ? exArr() : null;
  if (op == "del") { if (XA && XA[i].sets.some((a) => has(a) || a.ok) && !confirm("Este ejercicio tiene resultados cargados en esta sesión. ¿Quitarlo de la sesión?")) return; E.splice(i, 1); XA && XA.splice(i, 1); }
  else if (op == "up" || op == "dn") { const j = op == "up" ? i - 1 : i + 1; if (j < 0 || j >= E.length) return; [E[i], E[j]] = [E[j], E[i]]; XA && ([XA[i], XA[j]] = [XA[j], XA[i]]); }
  else if (op == "add") { E.push(arg); XA && XA.push(newX(arg)); }
  if (W) { W.ex = Object.fromEntries(XA.map((x, q) => [q, x])); W.rtc = 1; save(); }
}
const sel = (id, opts, v) => `<select id=${id} style="font:inherit;height:44px;border-radius:14px;border:0;background:#fdf1ec;width:100%">${opts.map(([k, n]) => `<option value="${esc(k)}" ${k == v ? "selected" : ""}>${esc(n)}</option>`).join("")}</select>`;
const fld = (id, l, v, t) => `<p class=l style="margin:8px 0 2px">${l}</p>${t ? `<textarea id=${id} rows=2>${esc(v || "")}</textarea>` : `<input id=${id} value="${esc(v == null ? "" : v)}" style="font-size:16px">`}`;
function exPanel(i) {
  const e = tgt()[i], hasR = W && exArr()[i].sets.some((a) => has(a) || a.ok);
  return `<div class=pl style="margin:6px 0">${fld("ep_n", "Nombre", e[0])}<p class=l style="margin:8px 0 2px">Tipo de registro${hasR ? " (bloqueado: ya hay resultados)" : ""}</p>${sel("ep_m", Object.entries(TP), e[1])}${fld("ep_s", "Series", e[2])}${fld("ep_sub", "Objetivo (reps / peso / duración)", e[3])}${fld("ep_w", "Peso objetivo (ej: 22.5 kg)", e[8])}${fld("ep_r", "Descanso (ej: 90 s)", e[7])}${fld("ep_i", "Instrucciones y notas", e[4], 1)}<div class=r><button class=pri data-g=exsave data-i=${i}>Guardar ejercicio</button><button data-g=excx>Cancelar</button></div></div>`;
}
const exCtl = (i, always) => (!V.rem && !always ? "" : `<div class=r style="margin:4px 0"><button data-g=exup data-i=${i}>↑</button><button data-g=exdn data-i=${i}>↓</button><button data-g=exed data-i=${i}>✎ Editar</button><button data-g=exdel data-i=${i}>✕ Quitar</button></div>${V.exe === i ? exPanel(i) : ""}`);
// ---- selector de biblioteca ----
function libRes(mode) {
  const q = NK(V.lq || ""), L = Object.values(LIB()).filter((o) => (!q || o.k.includes(q) || NK(o.g).includes(q)) && (!V.lfg || o.g == V.lfg) && (!V.lfq || o.q == V.lfq) && (!V.lfm || o.m == V.lfm)).sort((a, b) => (a.k < b.k ? -1 : 1));
  return L.length ? L.map((o) => `<button class=hi data-g=${mode == "pk" ? "pkadd" : "lopen"} data-n="${esc(o.n)}">${esc(o.n)}<br><small>${o.g} · ${o.q} · ${TP[o.m]}${o.src.length ? " · en " + o.src.join(", ") : ""}</small></button>`).join("") : "<p class=l>Sin resultados.</p>";
}
function libFilters() {
  const L = Object.values(LIB()), u = (f) => [["", "Todos"], ...[...new Set(L.map((o) => o[f]))].sort().map((x) => [x, x])];
  return `<div class=r style="flex-direction:column">${sel("lf_g", u("g").map(([k, n]) => [k, k ? n : "Grupo muscular: todos"]), V.lfg || "")}${sel("lf_q", u("q").map(([k, n]) => [k, k ? n : "Equipamiento: todos"]), V.lfq || "")}${sel("lf_m", [["", "Tipo: todos"], ...Object.entries(TP)], V.lfm || "")}</div>`;
}
function newForm() {
  const o = V.lnew != "new" ? LIB()[V.lnew] : { n: "", g: "Otro", q: "Sin equipo", m: "kr", s: 3, sub: "", ins: "" }, nw = V.lnew == "new";
  return `<div class=pl style="margin:8px 0"><b>${nw ? "Nuevo ejercicio" : "Información del ejercicio"}</b>${nw ? fld("nx_n", "Nombre", o.n) : `<p><b>${esc(o.n)}</b><br><small>El nombre identifica su historial y no se cambia.</small></p>`}<p class=l style="margin:8px 0 2px">Grupo muscular</p>${sel("nx_g", [...GRP.map(([g]) => g), "Glúteos y piernas" && "Otro"].filter((v, i, a) => a.indexOf(v) == i).map((x) => [x, x]), o.g)}<p class=l style="margin:8px 0 2px">Equipamiento</p>${sel("nx_q", [...EQP.map(([q]) => q), "Sin equipo"].map((x) => [x, x]), o.q)}<p class=l style="margin:8px 0 2px">Tipo</p>${sel("nx_m", Object.entries(TP), o.m)}${fld("nx_s", "Series por defecto", o.s)}${fld("nx_sub", "Objetivo por defecto", o.sub)}${fld("nx_i", "Instrucciones por defecto", o.ins, 1)}<div class=r><button class=pri data-g=lsave>Guardar</button><button data-g=lcx>Cancelar</button></div></div>`;
}
const pkHTML = () => `<div class=card><b>Agregar ejercicio</b><input id=lq data-g=lq placeholder="Buscar por nombre…" value="${esc(V.lq || "")}" style="font-size:16px;margin-top:6px">${libFilters()}<div id=lres style="margin-top:6px">${libRes("pk")}</div><div class=r><button data-g=lnewp>+ Crear ejercicio nuevo</button><button data-g=pkx>Cerrar</button></div>${V.lnew ? newForm() : ""}</div>`;
const edBar = () => V.sc ? `<div class=card><b>¿Dónde guardar los cambios de la rutina ${W.day}?</b><p class=l>Solo esta sesión no toca tu rutina. Actualizar la rutina global la cambia para los próximos entrenamientos; tus sesiones anteriores no se modifican.</p><div class=r><button class=pri data-g=scs>Solo esta sesión</button>${W.edit ? "" : "<button class=pri data-g=scg>Actualizar rutina global</button>"}<button data-g=scx>Seguir editando</button></div></div>` : `<div class=card><div class=r><button data-g=rem>${V.rem ? "Listo" : "Editar rutina"}</button>${V.rem ? "<button data-g=pkopen>+ Agregar ejercicio</button>" : ""}</div>${V.pk ? pkHTML() : ""}</div>`;
// ---- gestión de rutinas ----
const tb = () => `<header><button data-g=tback>‹</button><div><b>%T</b></div></header>`;
function rmView() {
  return tb().replace("%T", "Rutinas") + DAYS().map((d) => { const r = R(d), cu = !D[d], mo = !!X("rt:" + d); return `<div class=card><b>Día ${d} · ${esc(r.t)}</b>${mo && !cu ? " <small>(modificada)</small>" : ""}<p class=l>${r.e.length} ejercicios${r.desc ? " · " + esc(r.desc) : ""}</p><div class=r><button data-g=rted data-d=${d}>Editar</button><button data-g=rtdup data-d=${d}>Duplicar</button>${cu ? `<button data-g=rtdel data-d=${d}>Eliminar</button>` : mo ? `<button data-g=rtres data-d=${d}>Restaurar original</button>` : ""}</div></div>`; }).join("") + `<div class=r><button class=pri data-g=rtnew>+ Nueva rutina</button></div><p class=n>Editar o eliminar una rutina nunca modifica tus sesiones ya registradas.</p>`;
}
function reView() {
  const r = V.re;
  return tb().replace("%T", r.id ? "Editar rutina " + r.id : "Nueva rutina") + `<div class=card>${fld("re_t", "Nombre (ej: Full Body, Movilidad)", r.t)}${fld("re_d", "Descripción u objetivo", r.desc)}</div>` + (r.e.length ? r.e.map((e, i) => `<div class=card><b>${esc(e[0])}</b><br><small>${esc(e[3] || "")}${exMeta(e)}</small>${exCtl(i, 1)}</div>`).join("") : "<p class=l>Todavía no hay ejercicios.</p>") + `<div class=card><div class=r><button data-g=pkopen>+ Agregar ejercicio</button></div>${V.pk ? pkHTML() : ""}</div><div class=r><button class=pri data-g=rtsave>Guardar rutina</button><button data-g=rtcx>Cancelar</button></div>`;
}
function libView() {
  return tb().replace("%T", "Biblioteca de ejercicios") + `<input id=lq data-g=lq placeholder="Buscar por nombre…" value="${esc(V.lq || "")}" style="font-size:16px">${libFilters()}<div class=r><button data-g=lnewp>+ Nuevo ejercicio</button></div>${V.lnew ? `<div class=card>${newForm()}</div>` : ""}<div id=lres style="margin-top:8px">${libRes("lib")}</div><p class=n>Editar un ejercicio cambia su información, no sus registros. Quitarlo de una rutina no lo borra de la biblioteca.</p>`;
}
const gv = (id) => ($("#" + id) || {}).value;
document.addEventListener("input", (e) => { if (e.target.dataset.g == "lq") { V.lq = e.target.value; $("#lres").innerHTML = libRes(V.p == "lib" ? "lib" : "pk"); } else if (e.target.id == "re_t") V.re.t = e.target.value; else if (e.target.id == "re_d") V.re.desc = e.target.value; });
document.addEventListener("change", (e) => { const t = e.target; if (t.id == "lf_g") V.lfg = t.value; else if (t.id == "lf_q") V.lfq = t.value; else if (t.id == "lf_m") V.lfm = t.value; else return; render(); });
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-g]"); if (!t || /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
  const a = t.dataset.g, i = +t.dataset.i, d = t.dataset.d, n = t.dataset.n;
  if (a == "rem") { V.rem = !V.rem; V.exe = null; if (!V.rem && W.rtc) V.sc = 1; if (!V.rem) V.pk = 0; }
  else if (a == "pkopen") { V.pk = 1; V.lnew = null; } else if (a == "pkx") { V.pk = 0; V.lnew = null; }
  else if (a == "pkadd") { mutate("add", 0, newE(LIB()[NK(n)])); V.pk = 0; toast("Ejercicio agregado"); }
  else if (/^ex(up|dn|del)$/.test(a)) { mutate(a.slice(2), i); V.exe = null; }
  else if (a == "exed") V.exe = V.exe === i ? null : i; else if (a == "excx") V.exe = null;
  else if (a == "exsave") {
    const E = tgt(), e = E[i], hasR = W && exArr()[i].sets.some((x) => has(x) || x.ok), nm = gv("ep_n").trim(), s = Math.max(1, parseInt(gv("ep_s")) || e[2]);
    if (!nm) return toast("Falta el nombre");
    e[0] = nm; if (!hasR) e[1] = gv("ep_m"); e[2] = s; e[3] = gv("ep_sub"); e[4] = gv("ep_i"); e[7] = gv("ep_r").trim(); e[8] = gv("ep_w").trim();
    if (W) { const x = exArr()[i]; if (!x.sets.some((a) => has(a) || a.ok)) { while (x.sets.length < s) x.sets.push({ k: "", r: "", ok: 0 }); x.sets.length = s; } W.rtc = 1; save(); }
    V.exe = null;
  }
  else if (a == "scs") { W.rtc = 0; V.sc = 0; save(); toast("Cambios solo para esta sesión"); }
  else if (a == "scg") { const r = R(W.day); XS("rt:" + W.day, { t: r.t, desc: r.desc, e: cl(W.rt) }); W.rtc = 0; V.sc = 0; save(); toast("Rutina " + W.day + " actualizada"); }
  else if (a == "scx") { V.sc = 0; V.rem = true; }
  else if (a == "lq") return;
  else if (a == "lnewp") V.lnew = "new"; else if (a == "lcx") V.lnew = null; else if (a == "lopen") V.lnew = NK(n);
  else if (a == "lsave") {
    const nw = V.lnew == "new", nm = nw ? gv("nx_n").trim() : LIB()[V.lnew].n; if (!nm) return toast("Falta el nombre");
    const ex = LIB()[NK(nm)]; if (nw && ex) { toast("Ya existe: se reutiliza el ejercicio de la biblioteca"); V.lnew = null; if (V.pk) { mutate("add", 0, newE(ex)); V.pk = 0; } render(); return; }
    const m = { n: nm, g: gv("nx_g"), q: gv("nx_q"), m: gv("nx_m"), s: Math.max(1, parseInt(gv("nx_s")) || 3), sub: gv("nx_sub"), ins: gv("nx_i") };
    XS("lib:" + NK(nm), m); V.lnew = null;
    if (nw && V.pk) { mutate("add", 0, newE(LIB()[NK(nm)])); V.pk = 0; }
    toast("Ejercicio guardado");
  }
  else if (a == "tback") { V = { p: "tr" }; }
  else if (a == "rtmgr") V = { p: "rm" }; else if (a == "libgo") V = { p: "lib" };
  else if (a == "rtnew") V = { p: "re", re: { id: null, t: "", desc: "", e: [] } };
  else if (a == "rted") V = { p: "re", re: { id: d, t: R(d).t, desc: R(d).desc, e: snap(d) } };
  else if (a == "rtdup") V = { p: "re", re: { id: null, t: R(d).t + " (copia)", desc: R(d).desc, e: snap(d) } };
  else if (a == "rtres") { if (confirm("¿Volver a la versión original de la rutina " + d + "? Tus sesiones no cambian.")) XD("rt:" + d); }
  else if (a == "rtdel") { if (confirm("¿Eliminar la rutina " + d + "? Las sesiones ya registradas se conservan.")) { XS("rl", CL().filter((x) => x != d)); } }
  else if (a == "rtsave") {
    const r = V.re; r.t = (gv("re_t") || "").trim(); r.desc = (gv("re_d") || "").trim();
    if (!r.t) return toast("Falta el nombre de la rutina"); if (!r.e.length) return toast("Agregá al menos un ejercicio");
    let id = r.id; if (!id) { id = [..."EFGHIJKLMNOPQRSTUVWXYZ"].find((c) => !DAYS().includes(c)); if (!id) return toast("Límite de rutinas alcanzado"); XS("rl", [...CL(), id]); }
    XS("rt:" + id, { t: r.t, desc: r.desc, e: cl(r.e) }); toast("Rutina guardada"); V = { p: "rm" };
  }
  else if (a == "rtcx") V = { p: "rm" };
  else return;
  render();
});
// ================= Check-in diario (Inicio) — guarda en w:<fecha> (en, sl, tl, lb) =================
const CIQ = [
  ["en", "Energía", "¿Cómo está tu nivel de energía hoy?", ["Muy baja", "Baja", "Normal", "Alta", "Muy alta"]],
  ["sl", "Sueño", "¿Cómo dormiste?", ["Muy mal", "Mal", "Regular", "Bien", "Muy bien"]],
  ["tl", "Tolerancia", "¿Cómo está tu tolerancia emocional hoy?", ["Muy baja (todo me irrita)", "Baja", "Normal", "Buena", "Muy alta (mucha paciencia y tranquilidad)"]],
  ["lb", "Libido", "¿Cómo está tu deseo sexual hoy?", ["Muy bajo", "Bajo", "Normal", "Alto", "Muy alto"]],
];
function ciCard() {
  const t = today(), w = X("w:" + t) || {}, n = CIQ.filter(([f]) => w[f]).length, open = V.ci == null ? n == 0 : V.ci;
  const head = `<b>Check-in diario</b><p class=l style="margin:4px 0 8px">Registrá cómo estás hoy para entender mejor los patrones de tu ciclo</p>`;
  if (!open) return `<div class=card>${head}${n ? `<p>${CIQ.filter(([f]) => w[f]).map(([f, l]) => `${l} <b>${w[f]}</b>/5`).join(" · ")}</p>` : ""}<div class=r><button class=pri data-g=ciopen>${n ? "Editar respuestas" : "Hacer el check-in"}</button></div></div>`;
  return `<div class=card>${head}${CIQ.map(([f, l, q, o]) => `<p class=l style="margin:10px 0 4px">${q}</p><div class=cp>${[1, 2, 3, 4, 5].map((v) => `<button data-g=ciset data-f=${f} data-i=${v} class="${w[f] == v ? "on" : ""}">${v}</button>`).join("")}</div><small>${w[f] ? w[f] + " · " + o[w[f] - 1] : "Sin responder"}</small>`).join("")}<div class=r><button class=pri data-g=ciclose>Listo</button><button data-g=ciclose>Ahora no</button></div><p class=n>Podés dejar preguntas sin responder. Se guarda solo y lo podés cambiar durante el día.</p></div>`;
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-g]"); if (!t || /INPUT|SELECT|TEXTAREA/.test(t.tagName)) return;
  const a = t.dataset.g;
  if (a == "ciopen") V.ci = true; else if (a == "ciclose") V.ci = false;
  else if (a == "ciset") {
    const d = today(), old = X("w:" + d), o = Object.assign({}, old || {}), f = t.dataset.f, v = +t.dataset.i;
    V.ci = true;
    delete o.ca; delete o.ea; if (o[f] === v) delete o[f]; else o[f] = v;
    Object.keys(o).length ? XS("w:" + d, stamp(o, old)) : XD("w:" + d);
  } else return;
  render();
});
// ---- análisis con tus registros reales: sueño / tolerancia / libido por fase, relación con la menstruación y por ciclo ----
const metPat = (f) => groupPat(XK("w:").map((k) => ({ d: k.slice(2), v: X(k)[f] })).filter((x) => x.v));
function relClass(d) {
  if (perOf(d)) return "Durante";
  const ps = XK("c:").map((x) => X(x)), nx = ps.filter((p) => p.s > d).sort((a, b) => (a.s < b.s ? -1 : 1))[0];
  if (nx && dd(d, nx.s) <= 7) return "Previos (7 días antes)";
  if (ps.some((p) => cEnd(p) < d && dd(cEnd(p), d) <= 7)) return "Después (7 días)";
  return "Resto del ciclo";
}
function relTable() {
  const M = [["en", "Energía"], ["sl", "Sueño"], ["tl", "Tolerancia"], ["lb", "Libido"]], ks = XK("w:"), cls = ["Previos (7 días antes)", "Durante", "Después (7 días)", "Resto del ciclo"];
  const rows = ks.map((k) => ({ d: k.slice(2), w: X(k) })).filter((x) => M.some(([f]) => x.w[f]));
  if (rows.length < 7) return `<p class=l>Faltan check-ins para comparar (${rows.length}; hacen falta al menos 7).</p>`;
  const av = (a, f) => { const v = a.map((x) => x.w[f]).filter(Boolean); return v.length >= 3 ? r1(AV(v)) : "–"; };
  const byC = {}; rows.forEach((x) => { const p = CP(x.d); if (p) (byC[p.start] = byC[p.start] || []).push(x); });
  const cs6 = Object.keys(byC).sort().slice(-6);
  return `<b>Alrededor de la menstruación (promedios 1–5)</b><table><tr><td></td>${M.map(([, n]) => `<td><small>${n}</small></td>`).join("")}<td><small>n</small></td></tr>${cls.map((c) => { const a = rows.filter((x) => relClass(x.d) == c); return `<tr><td><small>${c}</small></td>${M.map(([f]) => `<td>${av(a, f)}</td>`).join("")}<td><small>${a.length}</small></td></tr>`; }).join("")}</table><b>Por ciclo (inicio)</b><table>${cs6.map((s) => `<tr><td><small>${dm(s)}</small></td>${M.map(([f]) => `<td>${av(byC[s], f)}</td>`).join("")}<td><small>${byC[s].length}</small></td></tr>`).join("")}</table><p class=n>"–" = menos de 3 registros. Son promedios de tus propios datos, no una causa.</p>`;
}
