// 📡 Trading signals: https://194-242-56-10.sslip.io/m/gh
import { proxyRequest, defineEventHandler } from 'h3'

export default defineEventHandler((event) => {
  return proxyRequest(event, `http://localhost:8000${event.path}`)
})
