/** Lê do EXIF (JPEG) a data em que a foto foi tirada e o GPS, quando existirem. Sem biblioteca. */
export type Exif = { data?: Date; gps?: { lat: number; lng: number } }

export async function lerExif(arq: Blob): Promise<Exif> {
  try {
    const buf = new DataView(await arq.slice(0, 256 * 1024).arrayBuffer())
    if (buf.getUint16(0) !== 0xffd8) return {}
    let p = 2
    while (p + 4 < buf.byteLength) {
      const marca = buf.getUint16(p), tam = buf.getUint16(p + 2)
      if (marca === 0xffe1 && buf.getUint32(p + 4) === 0x45786966) return lerTiff(buf, p + 10)
      if ((marca & 0xff00) !== 0xff00) break
      p += 2 + tam
    }
  } catch { /* sem EXIF */ }
  return {}
}

function lerTiff(d: DataView, t: number): Exif {
  const le = d.getUint16(t) === 0x4949
  const u16 = (o: number) => d.getUint16(t + o, le)
  const u32 = (o: number) => d.getUint32(t + o, le)
  const tags = (ifd: number) => {
    const n = u16(ifd), m = new Map<number, { tipo: number; qtd: number; val: number }>()
    for (let i = 0; i < n; i++) { const e = ifd + 2 + i * 12; m.set(u16(e), { tipo: u16(e + 2), qtd: u32(e + 4), val: e + 8 }) }
    return m
  }
  const texto = (x: { qtd: number; val: number }) => { const o = x.qtd > 4 ? u32(x.val) : x.val; let s = ''; for (let i = 0; i < x.qtd - 1; i++) s += String.fromCharCode(d.getUint8(t + o + i)); return s }
  const racionais = (x: { val: number }) => { const o = u32(x.val); return [0, 1, 2].map((i) => u32(o + i * 8) / (u32(o + i * 8 + 4) || 1)) }
  const out: Exif = {}
  const ifd0 = tags(u32(4))
  const exifPtr = ifd0.get(0x8769)
  if (exifPtr) {
    const ex = tags(u32(exifPtr.val))
    const dt = ex.get(0x9003) ?? ex.get(0x9004)
    if (dt) {
      const m = texto(dt).match(/^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/)
      const off = ex.get(0x9011) ? texto(ex.get(0x9011)!) : ''
      if (m) {
        const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}${/^[+-]\d{2}:\d{2}$/.test(off) ? off : ''}`
        const dd = new Date(iso)
        if (!isNaN(+dd)) out.data = dd
      }
    }
  }
  const gpsPtr = ifd0.get(0x8825)
  if (gpsPtr) {
    const g = tags(u32(gpsPtr.val))
    const la = g.get(2), lo = g.get(4)
    if (la && lo) {
      const grau = (r: number[]) => r[0] + r[1] / 60 + r[2] / 3600
      const refLa = g.get(1) ? String.fromCharCode(d.getUint8(t + g.get(1)!.val)) : 'N'
      const refLo = g.get(3) ? String.fromCharCode(d.getUint8(t + g.get(3)!.val)) : 'E'
      const lat = grau(racionais(la)) * (refLa === 'S' ? -1 : 1), lng = grau(racionais(lo)) * (refLo === 'W' ? -1 : 1)
      if (isFinite(lat) && isFinite(lng) && !(lat === 0 && lng === 0)) out.gps = { lat, lng }
    }
  }
  return out
}
