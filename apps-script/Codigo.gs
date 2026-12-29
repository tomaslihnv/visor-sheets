// Entrega al visor las hojas de los Rent Roll automáticos, solo a quien tenga sesión en el visor con un correo
// @situ.cl o @insiturentas.cl. Corre como la cuenta que lo publica: las planillas no se publican en la web.
//
// Publicar: Implementar → Nueva implementación → Aplicación web
//   Ejecutar como: Yo · Quién tiene acceso: Cualquier persona
// ("Cualquier persona" deja que el navegador lo llame; el acceso real lo decide el token, abajo).

const PLANILLAS = {
  irr: '1Lj842uhM_t-9vnDD6pcy11lWMAVPBXiIZV1nZr6kAP8', // 2. Rent Roll Irarrázaval (Automatico)
  ech: '1OwiMJifaI2K7mANXc9j_0HxwYm0tUjEwvDZCADbMyDs', // 2. Rent Roll Echaurren (Automatico)
  tm: '1Vjqzxz5K74Btim7oPDhdVXnNAkZdbxYq3XkXJBOu2Vc', // 2. Rent Roll Tomás Moro (automático)
}

// Base histórica de arriendo de cada edificio (aparte del Rent Roll; se actualiza sola a diario).
const BASES = {
  irr: '19Z_8Fyg2k2_Nw3YKTZBCycnkj-6VEJbU2cadpycFJpY', // Base Histórica Irarrázaval
  ech: '1C2wZzpccWFjjSuZwg5LGWbNSzz4n1VDpU5HATYALTMQ', // Base Histórica Echaurren
  tm: '1WnkuzyfeH2NFMWk_hITMsBOSO6t2BEM_YRg3JZ1XhAI', // Base Histórica Tomás Moro
}
// Hojas que se leen de la base histórica y no del Rent Roll.
const DE_BASE = { serie: '_serie' } // oculta: una fila por unidad y mes (renta, renta efectiva, inferido)
// Hojas de una planilla única para todos los edificios (cada fila dice de qué edificio es; el visor filtra).
const UNICAS = {
  mercado: { id: '16QrMtUiMevKnajOVqq-UJejSLlcn_BAXTsQTg_vxe2U', pestana: '_mercado' }, // Linea Mercado Visor: arriendo publicado por comuna y mes
}

// Hoja del visor → pestaña. Solo estas se entregan: Pendientes, Datos manuales, etc. no salen.
const PESTANAS = {
  estatus: 'EA',
  evolucion: 'Evolución',
  est: 'EST',
  bod: 'BOD',
  venc: 'VENC',
  sal: 'SAL',
  contratos: 'I. Contratos | Deptos.',
  reparacion: 'Reparación',
  uf: 'UF', // valor diario (SII): la UF de inicio de cada contrato en Renovaciones
  morosidad: '_Morosidad', // oculta: una fila por liquidación de PopEstate (la escribe la sincronización)
}

const DOMINIOS = ['situ.cl', 'insiturentas.cl']
// Clave web del proyecto de Firebase del visor: es pública (va en el sitio) y solo sirve para validar tokens.
const API_KEY = 'AIzaSyBGWWznP2htQmHGc2s1MZ1bZpPdyNUGuQA'

// El visor manda {token, edificio, hoja} como text/plain (así el navegador no hace preflight de CORS).
function doPost(e) {
  try {
    const { token, edificio, hoja } = JSON.parse(e.postData.contents)
    const correo = correoDelToken(token)
    if (!correo) return responder({ error: 'Tu sesión expiró. Vuelve a entrar al visor.' })
    if (!DOMINIOS.some((d) => correo.endsWith('@' + d))) return responder({ error: 'Sin acceso a los datos.' })

    const unica = UNICAS[hoja]
    const deBase = hoja in DE_BASE
    const id = !(edificio in PLANILLAS) ? null : unica ? unica.id : (deBase ? BASES : PLANILLAS)[edificio]
    const pestana = unica ? unica.pestana : deBase ? DE_BASE[hoja] : PESTANAS[hoja]
    if (!id || !pestana) return responder({ error: 'Hoja desconocida.' })
    const hojaCalc = SpreadsheetApp.openById(id).getSheetByName(pestana)
    if (!hojaCalc) return responder({ error: `La planilla no tiene la pestaña "${pestana}".` })
    // Rent Roll: valores tal como se ven (formato chileno), igual que el CSV de "Publicar en la web" que leía el visor.
    // Base histórica y planillas únicas: valores crudos, para no perder decimales de UF/m² (los números viajan con punto decimal).
    if (deBase || unica) return responder({ filas: sinFilasVaciasAlFinal(hojaCalc.getDataRange().getValues()).map((f) => f.map(crudo)) })
    return responder({ filas: sinFilasVaciasAlFinal(hojaCalc.getDataRange().getDisplayValues()) })
  } catch (err) {
    return responder({ error: 'Error al leer la planilla: ' + (err && err.message ? err.message : err) })
  }
}

// Valida el token de Firebase con Google (firma, vencimiento y proyecto) y devuelve el correo verificado.
// Se recuerda 10 minutos para no validar en cada hoja.
function correoDelToken(token) {
  if (!token) return null
  const cache = CacheService.getScriptCache()
  const clave = Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token))
  const guardado = cache.get(clave)
  if (guardado) return guardado

  const r = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + API_KEY, {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ idToken: token }),
    muteHttpExceptions: true,
  })
  if (r.getResponseCode() !== 200) return null
  const usuario = (JSON.parse(r.getContentText()).users || [])[0]
  if (!usuario || !usuario.email || !usuario.emailVerified) return null
  cache.put(clave, usuario.email.toLowerCase(), 600)
  return usuario.email.toLowerCase()
}

// Las pestañas de contratos traen ~1.200 filas de plantilla vacías con formato: no viajan al navegador.
function sinFilasVaciasAlFinal(filas) {
  let n = filas.length
  while (n > 0 && filas[n - 1].every((c) => c === '')) n--
  return filas.slice(0, n)
}

// Celda de getValues() para JSON: una fecha (p. ej. si "mes" quedó como fecha) pasa a 'aaaa-mm'.
function crudo(v) {
  return v instanceof Date ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM') : v
}

function responder(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON)
}

// Para probar desde el editor (Ejecutar → probarLectura): lee cada pestaña como doPost, sin token, y mide cuánto tarda.
function probarLectura() {
  for (const [ed, id] of Object.entries(PLANILLAS)) {
    const libro = SpreadsheetApp.openById(id)
    for (const [hoja, pestana] of Object.entries(PESTANAS)) {
      const h = libro.getSheetByName(pestana)
      const t = Date.now()
      const n = h ? sinFilasVaciasAlFinal(h.getDataRange().getDisplayValues()).length : 0 // lo mismo que doPost
      console.log(`${ed} · ${hoja} (${pestana}): ${h ? n + ' filas en ' + (Date.now() - t) + ' ms' : 'NO EXISTE'}`)
    }
  }
  for (const [ed, id] of Object.entries(BASES)) {
    for (const [hoja, pestana] of Object.entries(DE_BASE)) {
      const h = SpreadsheetApp.openById(id).getSheetByName(pestana)
      const t = Date.now()
      const n = h ? sinFilasVaciasAlFinal(h.getDataRange().getValues()).length : 0
      console.log(`${ed} · ${hoja} (base, ${pestana}): ${h ? n + ' filas en ' + (Date.now() - t) + ' ms' : 'NO EXISTE'}`)
    }
  }
  for (const [hoja, { id, pestana }] of Object.entries(UNICAS)) {
    const h = SpreadsheetApp.openById(id).getSheetByName(pestana)
    const t = Date.now()
    const n = h ? sinFilasVaciasAlFinal(h.getDataRange().getValues()).length : 0
    console.log(`todos · ${hoja} (única, ${pestana}): ${h ? n + ' filas en ' + (Date.now() - t) + ' ms' : 'NO EXISTE'}`)
  }
}
