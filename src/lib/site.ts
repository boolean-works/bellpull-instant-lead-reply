export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://bellpull-instant-lead-reply.vercel.app"
export const REPO = "https://github.com/boolean-works/bellpull-instant-lead-reply"
export const STUDIO = "https://booleanworks.com"
/** Demo customers get a reserved 555-01xx number, so a demo can never text a real phone. */
export const SANDBOX_NUMBER = /^\(\d{3}\) 555-01\d{2}$/
