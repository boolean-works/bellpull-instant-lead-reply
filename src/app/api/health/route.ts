import { connection } from "next/server"
import { assistantInfo } from "@/lib/run"
import { getStore } from "@/lib/store"
import { twilioConfig } from "@/lib/twilio"

export async function GET() {
  await connection()
  const a = assistantInfo()
  return Response.json({
    ok: true,
    assistant: a.kind, model: a.model,
    twilio: twilioConfig() ? "on" : "off (sandbox only)",
    store: getStore().kind,
    geocoder: process.env.BELLPULL_GEOCODER === "off" ? "off (ZIP centroids only)" : "US Census Geocoder (keyless), ZIP centroid fallback",
  })
}
