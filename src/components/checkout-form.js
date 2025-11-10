/** @jsx jsx */
import { jsx, Box, Label, Input, Button } from "theme-ui"
import { useState } from "react"
import { useCart } from "../store"
import {validateCart} from '../api/create'
import {sumTotal} from '../api/create'

export default function CheckoutForm() {
  const { cart } = useCart()
  const [state, setState] = useState()

  const handleChange = async event => {
    const value = event.target.value
    setState({
      ...state,
      [event.target.name]: value,
    })
  }

  const handleSubmit = async event => {
    event.preventDefault()
    // place in your checkout-form handleSubmit
async function handleSubmit(e) {
  e.preventDefault()
  try {
    console.log("Hello from handleSubmit")
    console.log (`posting to /api/create: ${ cart, state }`)
    /*
    const res = await fetch("/api/create", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cart, ...state }),
    }
    )
   
    // if server returned non-JSON body, parse text for diagnostics
    const text = await res.text()
    let body
    try { body = JSON.parse(text) } catch (_) { body = { raw: text } }

    console.log("create response status:", res.status, body)
    if (!res.ok) {
      // show message to user and stop
      throw new Error(body.error || body.raw || `Status ${res.status}`)
    }

    // success — redirect client if API returned redirect url
    if (body.redirect) {
      window.location.href = body.redirect
      return
    }
    // otherwise handle success as needed
  } catch (err) {
    console.error("checkout submit error:", err)
    alert("Payment error: " + (err.message || err))
  } */
}
    /*
    try {
      let response = await fetch("./api/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cart, ...state }),
      })
      console.log(response)
      let { redirect } = await response.json()
      if (redirect) {
        window.location.assign(redirect)
      }
    } catch (error) {
      console.error(error)
    }
    */
  }

  

  return (
    <Box
      as="form"
      sx={{
        variant: "forms.primary",
        position: "relative",
      }}
      onChange={handleChange}
      onSubmit={handleSubmit}
    >
      <Label htmlFor="name">Nombre</Label>
      <Input type="text" name="name" id="name" required />
      <Label htmlFor="address">Dirección</Label>
      <Input type="text" name="address" id="address" required />
      <Label htmlFor="email">Correo electrónico</Label>
      <Input type="email" name="email" id="email" required />
      <Button onClick={handleSubmit}>Proceder con el pago</Button>
    </Box>
  )
}
