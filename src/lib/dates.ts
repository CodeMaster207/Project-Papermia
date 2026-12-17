const p = (n: number) => String(n).padStart(2, "0")

export const isoOf = (d: Date) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
export const todayISO = () => isoOf(new Date())

export function addDays(iso: string, n: number) {
  const [y, m, d] = iso.split("-").map(Number)
  return isoOf(new Date(y, m - 1, d + n))
}

/** 2026-12-16 -> 16-12-2026 */
export const fmtDMY = (iso: string) => iso.split("-").reverse().join("-")

/** 19:00 -> 7pm, 19:30 -> 7:30pm */
export function fmtTime12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number)
  const h12 = h % 12 || 12
  return `${h12}${m ? `:${p(m)}` : ""}${h >= 12 ? "pm" : "am"}`
}

export function ordinal(n: number) {
  const s = ["th", "st", "nd", "rd"]
  const v = n % 100
  return n + (s[(v - 20) % 10] || s[v] || s[0])
}

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
]

/** Wednesday, 16th Dec 2026 */
export function fmtLongDate(d: Date) {
  return `${WEEKDAYS[d.getDay()]}, ${ordinal(d.getDate())} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`
}

/** 2:56 PM */
export function fmtClock(d: Date) {
  const h12 = d.getHours() % 12 || 12
  return `${h12}:${p(d.getMinutes())} ${d.getHours() >= 12 ? "PM" : "AM"}`
}

/** Whole days between two ISO dates (b - a). */
export function daysBetween(a: string, b: string) {
  const [ay, am, ad] = a.split("-").map(Number)
  const [by, bm, bd] = b.split("-").map(Number)
  return Math.round((Date.UTC(by, bm - 1, bd) - Date.UTC(ay, am - 1, ad)) / 86_400_000)
}

export function startOfExam(iso: string) {
  const [y, m, d] = iso.split("-").map(Number)
  return new Date(y, m - 1, d, 0, 0, 0)
}

/** "just now", "5 minutes ago", "3 days ago" */
export function timeAgo(iso: string, now: Date) {
  const sec = Math.max(0, Math.round((now.getTime() - new Date(iso).getTime()) / 1000))
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"} ago`
  if (sec < 45) return "just now"
  if (sec < 3600) return unit(Math.round(sec / 60), "minute")
  if (sec < 86400) return unit(Math.round(sec / 3600), "hour")
  if (sec < 86400 * 30) return unit(Math.round(sec / 86400), "day")
  if (sec < 86400 * 365) return unit(Math.round(sec / (86400 * 30)), "month")
  return unit(Math.round(sec / (86400 * 365)), "year")
}
