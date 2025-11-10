const contentful = require("contentful")
const { WebpayPlus } = require("transbank-sdk")
const { storePayment, updatePayment } = require("../src/utils/db")

if (process.env.WPP_CC && process.env.WPP_KEY) {
  WebpayPlus.configureForProduction(process.env.WPP_CC, process.env.WPP_KEY)
} else {
  WebpayPlus.configureForTesting()
}

async function validateCart(cart) {
  if (!Array.isArray(cart) || cart.length === 0) return []

  const contentfulClient = contentful.createClient({
    space: process.env.CONTENTFUL_SPACE_ID,
    accessToken: process.env.CONTENTFUL_ACCESS_TOKEN,
  })

  const contentful_ids = cart.map(item => item.contentful_id).filter(Boolean)
  if (contentful_ids.length === 0) return cart

  const { items: inventory } = await contentfulClient.getEntries({
    content_type: "book",
    "sys.id[in]": contentful_ids.join(","),
  })

  const validated = cart.map(item => {
    const check = inventory.find(({ sys }) => sys.id === item.contentful_id)
    if (!check) throw new Error(`Product not found: ${item.contentful_id}`)
    return { ...item, price: check.fields.price }
  })

  return validated
}

function sumTotal(cart) {
  return cart.reduce((acc, { quantity = 0, price = 0 }) => acc + quantity * price, 0)
}

module.exports = async (req, res) => {
  try {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method not allowed" })
      return
    }

    // log incoming request for debugging
    console.debug("API /api/create incoming request", { headers: req.headers && req.headers["content-type"] })

    // parse body robustly (some runtimes give string body)
    let payload = req.body
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload)
      } catch (e) {
        console.error("Invalid JSON body:", e)
        res.status(400).json({ error: "Invalid JSON body" })
        return
      }
    }

    const { name, address, email, cart } = payload || {}

    // basic validation
    if (!Array.isArray(cart) || cart.length === 0) {
      res.status(400).json({ error: "cart is required and must be a non-empty array" })
      return
    }
    if (!name || !email || !address) {
      res.status(400).json({ error: "name, address and email are required" })
      return
    }

    // environment checks that commonly break this flow
    if (!process.env.CONTENTFUL_SPACE_ID || !process.env.CONTENTFUL_ACCESS_TOKEN) {
      console.error("Missing Contentful env vars")
      res.status(500).json({ error: "Server misconfiguration: missing Contentful credentials" })
      return
    }
    if (!process.env.BASE_URL) {
      console.error("Missing BASE_URL env var")
      res.status(500).json({ error: "Server misconfiguration: missing BASE_URL" })
      return
    }

    // validate cart (catch Contentful/product errors separately)
    let validatedCart
    try {
      validatedCart = await validateCart(cart)
    } catch (err) {
      console.error("Cart validation failed:", err)
      res.status(400).json({ error: "Cart validation failed: " + (err.message || String(err)) })
      return
    }

    console.debug("validatedCart:", validatedCart)

    // store payment, guard against DB errors
    let payment
    try {
      payment = await storePayment({ cart: validatedCart, name, address, email, status: "INITIALIZED" })
    } catch (err) {
      console.error("storePayment failed:", err)
      res.status(500).json({ error: "Failed to create payment record" })
      return
    }

    const buyOrder = payment.ref?.value?.id || payment.id || String(Date.now())
    const sessionId = buyOrder
    const amount = sumTotal(validatedCart)
    const returnUrl = `${process.env.BASE_URL}/api/commit`

    // create transaction with Webpay, surface gateway errors separately
    let tx
    try {
      tx = await new WebpayPlus.Transaction().create(buyOrder, sessionId, amount, returnUrl)
    } catch (err) {
      console.error("Payment gateway error:", err)
      // try to record gateway failure in DB (best-effort)
      try { await updatePayment(buyOrder, { error: err.message || String(err) }) } catch (e) { console.error("updatePayment after gateway failure also failed:", e) }
      res.status(502).json({ error: "Payment gateway error" })
      return
    }

    const { url, token } = tx || {}
    if (!url || !token) {
      console.error("Unexpected response from payment gateway", tx)
      res.status(502).json({ error: "Invalid response from payment gateway" })
      return
    }

    try {
      await updatePayment(buyOrder, { token, amount })
    } catch (err) {
      console.error("updatePayment failed:", err)
      // still redirect user to payment page even if DB update failed, but inform in response
      res.status(500).json({ error: "Payment created but failed to persist token" })
      return
    }

    res.json({ redirect: url + "?token_ws=" + token })
  } catch (err) {
    console.error("API /api/create unhandled error:", err)
    res.status(500).json({ error: err.message || String(err) })
  }
}

// ...existing code...
/*
const contentful = require("contentful")
const { WebpayPlus } = require("transbank-sdk")
const { storePayment, updatePayment } = require("../src/utils/db")

if (process.env.WPP_CC && process.env.WPP_KEY) {
  WebpayPlus.configureForProduction(process.env.WPP_CC, process.env.WPP_KEY)
} else {
  WebpayPlus.configureForTesting()
}

 async function validateCart(cart) {
  const contentfulClient = contentful.createClient({
    space: process.env.CONTENTFUL_SPACE_ID,
    accessToken: process.env.CONTENTFUL_ACCESS_TOKEN,
  })
  const contentful_ids = cart.map(item => item.contentful_id)
  const { items: inventory } = await contentfulClient.getEntries({
    content_type: "book",
    "sys.id[in]": contentful_ids.join(","),
  })
  const validated = cart.map(item => {
    const check = inventory.find(({ sys }) => sys.id === item.contentful_id)
    item.price = check.fields.price
    return item
  })
  return validated
}

 function sumTotal(cart) {
  return cart.reduce((acc, { quantity, price }) => acc + quantity * price, 0)
}

module.exports = async (req, res) => {
  try {
    const { name, address, email } = req.body
    const cart = await validateCart(req.body.cart)
    const payment = await storePayment({ cart, name, address, email, status: "INITIALIZED" })
    const buyOrder = payment.ref.value.id
    const sessionId = payment.ref.value.id
    const amount = sumTotal(cart)
    const returnUrl = `${process.env.BASE_URL}/api/commit`

    const { url, token } = await new WebpayPlus.Transaction().create(buyOrder, sessionId, amount, returnUrl)

    await updatePayment(buyOrder, { token, amount })

    res.json({ redirect: url + "?token_ws=" + token })
  } catch (err) {
    res.status(500)
    res.json({ error: err.toString() })
  }
}
*/