import { test } from "node:test"
import assert from "node:assert/strict"
import twilio from "twilio"
import { e164, twilioSignature, twiml, validTwilioSignature } from "./twilio"

const TOKEN = "12345abcdef12345abcdef12345abcdef"
const URL = "https://bellpull.example.com/api/twilio/sms"
const PARAMS = { From: "+16025550150", To: "+16025550167", Body: "My AC is blowing warm air & it's 110°", MessageSid: "SM00000000000000000000000000000000", AccountSid: "AC00000000000000000000000000000000" }

test("our webhook signature matches Twilio's own library", () => {
  const ours = twilioSignature(TOKEN, URL, PARAMS)
  assert.equal(ours, twilio.getExpectedTwilioSignature(TOKEN, URL, PARAMS))
  assert.equal(twilio.validateRequest(TOKEN, ours, URL, PARAMS), true)
  assert.equal(validTwilioSignature(TOKEN, ours, URL, PARAMS), true)
})

test("tampered body, wrong URL or missing header is rejected", () => {
  const sig = twilioSignature(TOKEN, URL, PARAMS)
  assert.equal(validTwilioSignature(TOKEN, sig, URL, { ...PARAMS, Body: "STOP" }), false)
  assert.equal(validTwilioSignature(TOKEN, sig, URL + "?x=1", PARAMS), false)
  assert.equal(validTwilioSignature(TOKEN, null, URL, PARAMS), false)
  assert.equal(validTwilioSignature("wrongtoken", sig, URL, PARAMS), false)
})

test("TwiML escapes the text and E.164 handles US numbers only", () => {
  assert.equal(twiml(["a < b & c"]), '<?xml version="1.0" encoding="UTF-8"?><Response><Message>a &lt; b &amp; c</Message></Response>')
  assert.equal(e164("(602) 555-0150"), "+16025550150")
  assert.equal(e164("1 602 555 0150"), "+16025550150")
  assert.equal(e164("020 7946 0123"), null)
})
