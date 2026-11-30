// Tipos mínimos de qrcode-generator 2.0.4 (Kazuhiko Arase, licencia MIT), copiado en qrcode.js
type ErrorCorrectionLevel = 'L' | 'M' | 'Q' | 'H'
export interface QRCode {
  addData(data: string): void
  make(): void
  getModuleCount(): number
  isDark(row: number, col: number): boolean
}
export declare const qrcode: (typeNumber: number, errorCorrectionLevel: ErrorCorrectionLevel) => QRCode
export default qrcode
