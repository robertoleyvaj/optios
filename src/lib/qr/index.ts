// QR en SVG, sin dependencias externas (usa qrcode-generator copiado aquí, licencia MIT)
import qrcode from './qrcode'

export function qrSvg(texto: string, tam = 220): string {
  const q = qrcode(0, 'M')
  q.addData(texto)
  q.make()
  const n = q.getModuleCount(), m = 2, total = n + m * 2
  let path = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) path += `M${c + m} ${r + m}h1v1h-1z`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${tam}" height="${tam}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${path}" fill="#0B0E14"/></svg>`
}
