// ...existing code...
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

    // Some runtimes give req.body as string; guard against that
    let payload = req.body
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload)
      } catch (e) {
        res.status(400).json({ error: "Invalid JSON body" })
        return
      }
    }

    const { name, address, email, cart } = payload || {}

    if (!Array.isArray(cart) || cart.length === 0) {
      res.status(400).json({ error: "cart is required and must be a non-empty array" })
      return
    }
    if (!name || !email || !address) {
      res.status(400).json({ error: "name, address and email are required" })
      return
    }

    const validatedCart = await validateCart(cart)
    const payment = await storePayment({ cart: validatedCart, name, address, email, status: "INITIALIZED" })

    // adapt to your DB return shape; this assumes payment.ref.value.id exists
    const buyOrder = payment.ref?.value?.id || payment.id || String(Date.now())
    const sessionId = buyOrder
    const amount = sumTotal(validatedCart)
    const returnUrl = `${process.env.BASE_URL}/api/commit`

    const { url, token } = await new WebpayPlus.Transaction().create(buyOrder, sessionId, amount, returnUrl)

    await updatePayment(buyOrder, { token, amount })

    res.json({ redirect: url + "?token_ws=" + token })
  } catch (err) {
    console.error("API /api/create error:", err)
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