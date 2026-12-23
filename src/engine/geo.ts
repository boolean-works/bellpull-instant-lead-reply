import { ZIP_CENTROIDS } from "./data/zip-centroids"

export type LngLat = [number, number]

/** The area Dry Wash sends techs to: central Phoenix, Tempe and south Scottsdale. Drawn by hand for the sample. */
export const SERVICE_AREA: LngLat[] = [
  [-112.2, 33.4], [-112.2, 33.58], [-112.12, 33.645], [-111.99, 33.645], [-111.9, 33.56],
  [-111.89, 33.45], [-111.91, 33.37], [-112.05, 33.36], [-112.14, 33.37],
]

/** Ray casting: count how many polygon edges a ray from the point crosses. Odd means inside. */
export function pointInPolygon([x, y]: LngLat, poly: LngLat[] = SERVICE_AREA): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]
    const [xj, yj] = poly[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

export function extractZip(text: string): string | null {
  const m = text.match(/\b(8[0-9]{4})(?:-\d{4})?\b/)
  return m ? m[1] : null
}

/** Street-ish text: a house number and a street word, e.g. "200 W Washington St". */
export function looksLikeAddress(text: string): string | null {
  const m = text.match(/\b\d{1,6}\s+(?:[NSEW]\.?\s+)?[A-Za-z0-9.' ]{2,40}?\b(?:st|street|ave|avenue|rd|road|dr|drive|ln|lane|blvd|boulevard|way|ct|court|pl|place|pkwy|parkway|cir|circle|trl|trail)\b\.?(?:[ ,]+(?:apt|unit|#)\s*\w+)?(?:[ ,]+[A-Za-z ]+)?(?:[ ,]+(?:az|arizona))?(?:[ ,]+8\d{4})?/i)
  return m ? m[0].trim().replace(/[ ,]+$/, "") : null
}

export interface AreaCheck {
  inside: boolean
  point: LngLat | null
  zip: string | null
  source: "census-geocoder" | "zip-centroid" | "none"
  matchedAddress?: string
  note: string
}

export interface Geocoder { (address: string): Promise<{ point: LngLat; matched: string; zip?: string } | null> }

/**
 * US Census Bureau geocoder: free and keyless. Used when an address has a street line.
 * https://geocoding.geo.census.gov/geocoder/Geocoding_Services_API.html
 */
export const censusGeocoder: Geocoder = async (address) => {
  const url = new URL("https://geocoding.geo.census.gov/geocoder/locations/onelineaddress")
  url.searchParams.set("address", /phoenix|tempe|scottsdale|az\b|arizona/i.test(address) ? address : `${address}, Phoenix, AZ`)
  url.searchParams.set("benchmark", "Public_AR_Current")
  url.searchParams.set("format", "json")
  const res = await fetch(url, { signal: AbortSignal.timeout(3500), headers: { accept: "application/json" } })
  if (!res.ok) return null
  const data = (await res.json()) as { result?: { addressMatches?: { matchedAddress: string; coordinates: { x: number; y: number }; addressComponents?: { zip?: string } }[] } }
  const m = data.result?.addressMatches?.[0]
  return m ? { point: [m.coordinates.x, m.coordinates.y], matched: m.matchedAddress, zip: m.addressComponents?.zip } : null
}

/** Is this address inside the service area? Street addresses go to the geocoder; otherwise the ZIP's centroid is used. */
export async function checkArea(text: string, geocode: Geocoder | null = censusGeocoder): Promise<AreaCheck> {
  const street = looksLikeAddress(text)
  const zip = extractZip(text)
  if (street && geocode) {
    try {
      const g = await geocode(street.includes(zip ?? "@@") || !zip ? street : `${street} ${zip}`)
      if (g) {
        const inside = pointInPolygon(g.point)
        return { inside, point: g.point, zip: g.zip ?? zip, source: "census-geocoder", matchedAddress: g.matched, note: `Census geocoder matched "${g.matched}"` }
      }
    } catch { /* fall through to the ZIP */ }
  }
  if (zip) {
    const c = ZIP_CENTROIDS[zip]
    if (c) return { inside: pointInPolygon(c), point: c, zip, source: "zip-centroid", note: `Centre of ZIP ${zip} (Census 2024 gazetteer)` }
    return { inside: false, point: null, zip, source: "zip-centroid", note: `ZIP ${zip} isn't in the Phoenix metro list` }
  }
  return { inside: false, point: null, zip: null, source: "none", note: "No street address or ZIP found" }
}
