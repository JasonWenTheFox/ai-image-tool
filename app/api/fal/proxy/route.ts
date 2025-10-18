import { NextResponse } from "next/server"

interface FalProxyPayload {
  endpoint: string
  requestId: string
  apiKey: string
  resource: "status" | "result"
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<FalProxyPayload>
    const { endpoint, requestId, apiKey, resource } = body

    if (!endpoint || !requestId || !apiKey || !resource) {
      return NextResponse.json({ success: false, error: "Missing required parameters" }, { status: 400 })
    }

    const normalizedEndpoint = endpoint.replace(/\/$/, "")
    const path = resource === "result" ? `/requests/${requestId}` : `/requests/${requestId}/status`
    const url = `${normalizedEndpoint}${path}`

    const response = await fetch(url, {
      headers: {
        Authorization: `Key ${apiKey}`,
      },
    })

    console.info("[FAL proxy]", {
      url,
      status: response.status,
      ok: response.ok,
    })

    const contentType = response.headers.get("content-type") || "application/json"
    const payload = await response.text()

    return new NextResponse(payload, {
      status: response.status,
      headers: {
        "Content-Type": contentType,
      },
    })
  } catch (error) {
    console.error("FAL proxy request failed:", error)
    return NextResponse.json({ success: false, error: "Failed to proxy request" }, { status: 500 })
  }
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
    },
  })
}
