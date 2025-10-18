import type { ProviderConfig } from "./providers"
import { logDebug } from "./logger"

export interface GenerationParams {
  prompt: string
  imageSize: string
  numImages: number
  seed?: number
  safetyChecker?: boolean
  syncMode?: boolean
  images?: File[]
}

export interface GenerationResult {
  id: string
  images: string[]
  provider: string
  params: GenerationParams
  timestamp: number
  status: "success" | "error"
  error?: string
}

async function callFalAPI(provider: ProviderConfig, params: GenerationParams): Promise<string[]> {
  const normalizeEndpoint = (path: string) => path.replace(/\/$/, "")
  const baseEndpoint = normalizeEndpoint(provider.endpoint)

  const [width, height] = params.imageSize.split("x").map(Number)
  const payload: Record<string, unknown> = {
    prompt: params.prompt,
    image_size: { width, height },
    num_images: params.numImages,
    sync_mode: params.syncMode ?? true,
  }

  if (typeof params.seed === "number") {
    payload.seed = params.seed
  }

  if (typeof params.safetyChecker === "boolean") {
    payload.enable_safety_checker = params.safetyChecker
  }

  if (params.images && params.images.length > 0) {
    delete payload.image_size
    const toDataUrl = (file: File) =>
      new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => {
          if (typeof reader.result === "string") {
            resolve(reader.result)
          } else {
            reject(new Error("无法读取图片数据"))
          }
        }
        reader.onerror = () => reject(reader.error ?? new Error("读取图片数据失败"))
        reader.readAsDataURL(file)
      })

    payload.image_url = await toDataUrl(params.images[0])
    const isClarityUpscaler = baseEndpoint.includes("clarity-upscaler")

    if (isClarityUpscaler) {
      delete payload.image_size
      delete payload.num_images
    }

    if (payload.prompt == null || payload.prompt === "") {
      payload.prompt = "masterpiece, best quality, highres"
    }

    if (payload.negative_prompt == null) {
      payload.negative_prompt = "(worst quality, low quality, normal quality:2)"
    }

    if (payload.upscale_factor == null) {
      payload.upscale_factor = 2
    }

    if (payload.creativity == null) {
      payload.creativity = 0.35
    }

    if (payload.resemblance == null) {
      payload.resemblance = 0.6
    }

    if (payload.guidance_scale == null) {
      payload.guidance_scale = 4
    }

    if (isClarityUpscaler) {
      payload.num_inference_steps = payload.num_inference_steps ?? 18
    } else if (payload.num_inference_steps == null) {
      payload.num_inference_steps = 18
    }

    if (payload.enable_safety_checker == null) {
      payload.enable_safety_checker = true
    }
  }

  await logDebug({
    message: "FAL request dispatch",
    details: {
      provider: provider.id,
      endpoint: provider.endpoint,
      mode: params.images && params.images.length > 0 ? "img2img" : "txt2img",
      promptPreview: params.prompt.substring(0, 120),
      promptLength: params.prompt.length,
      numImages: params.numImages,
      syncMode: payload.sync_mode,
      hasImageInput: Boolean(params.images?.length),
    },
  })

  const response = await fetch(provider.endpoint, {
    method: "POST",
    headers: {
      Authorization: `Key ${provider.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  })

  const data = await response.json().catch(async () => {
    const fallback = await response.text()
    throw new Error(fallback || "FAL API 返回了无效的响应。")
  })

  await logDebug({
    message: "FAL initial response received",
    details: {
      provider: provider.id,
      status: response.status,
      ok: response.ok,
      requestId: data?.request_id,
    },
  })

  if (!response.ok) {
    const detail = data?.error || data?.message || data?.detail || "未知错误"
    await logDebug({
      level: "error",
      message: "FAL request failed",
      details: {
        provider: provider.id,
        status: response.status,
        detail,
      },
    })
    throw new Error(`FAL API error: ${typeof detail === "string" ? detail : JSON.stringify(detail)}`)
  }

  const pollFalQueue = async (requestId: string): Promise<any> => {
    const statusUrl = `${baseEndpoint}/requests/${requestId}/status`
    const resultUrl = `${baseEndpoint}/requests/${requestId}`
    const maxAttempts = 30
    const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

    const proxyRequest = async (
      resourceType: "status" | "result",
      endpointCandidate: string,
      fallbackAttempted = false,
    ): Promise<{ response: Response; endpointUsed: string }> => {
      const response = await fetch("/api/fal/proxy", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          endpoint: endpointCandidate,
          requestId,
          apiKey: provider.apiKey,
          resource: resourceType,
        }),
      })

      if (!response.ok && !fallbackAttempted && (response.status === 404 || response.status === 405)) {
        const segments = endpointCandidate.split("/")
        if (segments.length > 4) {
          const fallbackEndpoint = segments.slice(0, -1).join("/")
          await logDebug({
            message: "FAL proxy fallback endpoint",
            details: {
              originalEndpoint: endpointCandidate,
              fallbackEndpoint,
              resourceType,
              responseStatus: response.status,
            },
          })
          return await proxyRequest(resourceType, fallbackEndpoint, true)
        }
      }

      return { response, endpointUsed: endpointCandidate }
    }

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const { response: statusResponse, endpointUsed: statusEndpoint } = await proxyRequest("status", baseEndpoint)

      if (!statusResponse.ok) {
        const statusText = await statusResponse.text()
        await logDebug({
          level: "error",
          message: "FAL queue status fetch failed",
          details: {
            provider: provider.id,
            requestId,
            attempt: attempt + 1,
            status: statusResponse.status,
            body: statusText,
            endpoint: statusEndpoint,
          },
        })
        throw new Error(statusText || "FAL 队列状态查询失败。")
      }

      const statusData = await statusResponse.json().catch(() => ({}))
      const status = (statusData?.status || statusData?.state || "").toString().toLowerCase()

      await logDebug({
        message: "FAL queue status polled",
        details: {
          provider: provider.id,
          requestId,
          attempt: attempt + 1,
          status,
          endpoint: statusEndpoint,
        },
      })

      if (status === "completed" || status === "succeeded" || status === "success") {
        const { response: resultResponse, endpointUsed: resultEndpoint } = await proxyRequest("result", baseEndpoint)

        if (!resultResponse.ok) {
          const resultText = await resultResponse.text()
          await logDebug({
            level: "error",
            message: "FAL queue result fetch failed",
            details: {
              provider: provider.id,
              requestId,
              status: resultResponse.status,
              body: resultText,
              endpoint: resultEndpoint,
            },
          })
          throw new Error(resultText || "FAL 队列结果获取失败。")
        }

        const resultData = await resultResponse.json()

        await logDebug({
          message: "FAL queue result received",
          details: {
            provider: provider.id,
            requestId,
            endpoint: resultEndpoint,
            imageCount: Array.isArray(resultData?.images) ? resultData.images.length : undefined,
          },
        })

        return resultData
      }

      if (status === "failed" || status === "error") {
        const reason = statusData?.error || statusData?.message || "FAL 队列任务执行失败。"
        await logDebug({
          level: "error",
          message: "FAL queue task failed",
          details: {
            provider: provider.id,
            requestId,
            reason,
          },
        })
        throw new Error(typeof reason === "string" ? reason : JSON.stringify(reason))
      }

      await delay(2000)
    }

    await logDebug({
      level: "warn",
      message: "FAL queue polling timed out",
      details: {
        provider: provider.id,
        requestId,
        maxAttempts,
      },
    })

    throw new Error("FAL 队列等待超时，请稍后重试或手动查询。")
  }

  const extractImageUrls = (result: unknown): string[] => {
    if (!result) return []

    if (Array.isArray(result)) {
      return result
        .map((item) => {
          if (!item) return null
          if (typeof item === "string") return item
          if (typeof item === "object" && "url" in item && typeof item.url === "string") return item.url
          if (typeof item === "object" && "b64_json" in item && typeof item.b64_json === "string") {
            return `data:image/png;base64,${item.b64_json}`
          }
          return null
        })
        .filter((url): url is string => Boolean(url))
    }

    if (typeof result === "object" && result !== null) {
      if ("url" in result && typeof (result as { url: unknown }).url === "string") {
        return [(result as { url: string }).url]
      }
      if ("b64_json" in result && typeof (result as { b64_json: unknown }).b64_json === "string") {
        return [`data:image/png;base64,${(result as { b64_json: string }).b64_json}`]
      }
      if ("image" in result && result.image) {
        return extractImageUrls((result as { image: unknown }).image)
      }
    }

    return []
  }

  const imageCandidates = [
    ...extractImageUrls(data?.images),
    ...extractImageUrls(data?.image),
    ...extractImageUrls(data?.output),
    ...extractImageUrls(data?.result?.images),
    ...extractImageUrls(data?.result?.image),
    ...extractImageUrls(data?.result),
  ].filter(Boolean)

  const images = Array.from(new Set(imageCandidates))

  if (images.length === 0) {
    if (data?.request_id) {
      if (params.syncMode !== false) {
        const queueData = await pollFalQueue(data.request_id)
        await logDebug({
          message: "FAL queue final payload",
          details: {
            provider: provider.id,
            requestId: data.request_id,
            status: queueData?.status,
            keys: queueData ? Object.keys(queueData) : null,
          },
        })

        const queueImages = [
          ...extractImageUrls(queueData?.images),
          ...extractImageUrls(queueData?.image),
          ...extractImageUrls(queueData?.output),
          ...extractImageUrls(queueData?.result?.images),
          ...extractImageUrls(queueData?.result?.image),
          ...extractImageUrls(queueData?.result),
        ].filter(Boolean)

        if (queueImages.length > 0) {
          await logDebug({
            message: "FAL queue images returned after polling",
            details: {
              provider: provider.id,
              requestId: data.request_id,
              imageCount: queueImages.length,
            },
          })
          return Array.from(new Set(queueImages))
        }

        const queueError = queueData?.error || queueData?.message
        if (queueError) {
          await logDebug({
            level: "error",
            message: "FAL queue reported error",
            details: {
              provider: provider.id,
              requestId: data.request_id,
              error: queueError,
            },
          })
          throw new Error(
            typeof queueError === "string"
              ? `FAL 请求失败: ${queueError}`
              : `FAL 请求失败: ${JSON.stringify(queueError)}`,
          )
        }

        if (queueData?.status && queueData.status !== "completed") {
          await logDebug({
            level: "warn",
            message: "FAL queue finished without images",
            details: {
              provider: provider.id,
              requestId: data.request_id,
              status: queueData.status,
            },
          })
        }

        throw new Error(
          `FAL 队列未返回图像结果，状态: ${queueData?.status || "未知"}。Request ID: ${data.request_id}`,
        )
      }

      throw new Error(
        `FAL 请求已提交，请稍后在队列中查询结果或启用同步模式。Request ID: ${data.request_id}`,
      )
    }
    throw new Error("FAL API 未返回图像结果。")
  }

  await logDebug({
    message: "FAL request completed with images",
    details: {
      provider: provider.id,
      imageCount: images.length,
      requestId: data?.request_id,
    },
  })

  return images
}

async function callOpenAIAPI(provider: ProviderConfig, params: GenerationParams): Promise<string[]> {
  await logDebug({
    message: "OpenAI image request dispatch",
    details: {
      provider: provider.id,
      endpoint: provider.endpoint,
      promptPreview: params.prompt.substring(0, 120),
      promptLength: params.prompt.length,
      numImages: params.numImages,
      imageSize: params.imageSize,
    },
  })

  const response = await fetch(provider.endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${provider.apiKey}`,
    },
    body: JSON.stringify({
      prompt: params.prompt,
      n: params.numImages,
      size: params.imageSize.replace("x", "x"),
      response_format: "url",
    }),
  })

  if (!response.ok) {
    const error = await response.json()
    await logDebug({
      level: "error",
      message: "OpenAI image request failed",
      details: {
        provider: provider.id,
        status: response.status,
        error: error?.error?.message || error,
      },
    })
    throw new Error(`OpenAI API error: ${error.error?.message || "Unknown error"}`)
  }

  const data = await response.json()
  await logDebug({
    message: "OpenAI image request completed",
    details: {
      provider: provider.id,
      status: response.status,
      imageCount: Array.isArray(data?.data) ? data.data.length : undefined,
    },
  })
  return data.data?.map((item: { url: string }) => item.url) || []
}

export async function generateImages(provider: ProviderConfig, params: GenerationParams): Promise<string[]> {
  const hasInputImages = params.images && params.images.length > 0

  async function parseJson(response: Response) {
    const text = await response.text()
    try {
      return JSON.parse(text)
    } catch {
      throw new Error(text || "NewAPI response parsing failed")
    }
  }

  async function callNewAPI(): Promise<string[]> {
    if (hasInputImages) {
      const formData = new FormData()
      formData.append("prompt", params.prompt)
      formData.append("n", params.numImages.toString())
      formData.append("size", params.imageSize)

      params.images?.forEach((image, index) => {
        formData.append(index === 0 ? "image" : "image[]", image)
      })

      const editEndpoint =
        provider.editEndpoint ||
        (provider.endpoint.endsWith("/generations")
          ? provider.endpoint.replace(/\/generations$/, "/edits")
          : provider.endpoint)

      await logDebug({
        message: "NewAPI image edit dispatch",
        details: {
          provider: provider.id,
          endpoint: editEndpoint,
          promptPreview: params.prompt.substring(0, 120),
          promptLength: params.prompt.length,
          numImages: params.numImages,
          imageSize: params.imageSize,
          imageCount: params.images?.length,
        },
      })

      const response = await fetch(editEndpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${provider.apiKey}`,
        },
        body: formData,
      })

      const data = await parseJson(response)

      if (!response.ok) {
        const message = data?.error?.message || data?.message || "NewAPI image edit failed"
        await logDebug({
          level: "error",
          message: "NewAPI image edit failed",
          details: {
            provider: provider.id,
            status: response.status,
            error: message,
          },
        })
        throw new Error(`NewAPI API error: ${message}`)
      }

      const images =
        data?.data?.map((item: { url?: string; b64_json?: string }) => {
          if (item?.url) return item.url
          if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`
          return null
        }) || []

      if (!images.length) {
        await logDebug({
          level: "warn",
          message: "NewAPI image edit returned no images",
          details: {
            provider: provider.id,
          },
        })
        throw new Error("NewAPI did not return any edited images")
      }

      const filtered = images.filter(Boolean) as string[]

      await logDebug({
        message: "NewAPI image edit completed",
        details: {
          provider: provider.id,
          imageCount: filtered.length,
        },
      })

      return filtered
    }

    await logDebug({
      message: "NewAPI image generation dispatch",
      details: {
        provider: provider.id,
        endpoint: provider.endpoint,
        promptPreview: params.prompt.substring(0, 120),
        promptLength: params.prompt.length,
        numImages: params.numImages,
        imageSize: params.imageSize,
      },
    })

    const response = await fetch(provider.endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${provider.apiKey}`,
      },
      body: JSON.stringify({
        prompt: params.prompt,
        n: params.numImages,
        size: params.imageSize,
        response_format: "url",
      }),
    })

    const data = await parseJson(response)

    if (!response.ok) {
      const message = data?.error?.message || data?.message || "NewAPI image generation failed"
      await logDebug({
        level: "error",
        message: "NewAPI image generation failed",
        details: {
          provider: provider.id,
          status: response.status,
          error: message,
        },
      })
      throw new Error(`NewAPI API error: ${message}`)
    }

    const images =
      data?.data?.map((item: { url?: string; b64_json?: string }) => {
        if (item?.url) return item.url
        if (item?.b64_json) return `data:image/png;base64,${item.b64_json}`
        return null
      }) || []

    if (!images.length) {
      await logDebug({
        level: "warn",
        message: "NewAPI image generation returned no images",
        details: {
          provider: provider.id,
        },
      })
      throw new Error("NewAPI did not return any generated images")
    }

    const filtered = images.filter(Boolean) as string[]

    await logDebug({
      message: "NewAPI image generation completed",
      details: {
        provider: provider.id,
        imageCount: filtered.length,
      },
    })

    return filtered
  }

  switch (provider.id) {
    case "fal":
      return await callFalAPI(provider, params)
    case "openai":
      return await callOpenAIAPI(provider, params)
    case "newapi":
      return await callNewAPI()
    default:
      throw new Error(`Unknown provider: ${provider.id}`)
  }
}

export interface NewApiModelsResponse {
  success: boolean
  data?: Record<string, string[]>
  message?: string
}

export async function fetchNewApiModels(provider: ProviderConfig): Promise<NewApiModelsResponse> {
  if (!provider.endpoint) {
    throw new Error("NewAPI endpoint 未配置")
  }

  const authToken = provider.userToken || provider.apiKey
  if (!authToken) {
    throw new Error("请先在设置中填写 NewAPI API Key 或用户 Token")
  }

  const endpointUrl = new URL(provider.endpoint)
  const baseOrigin = `${endpointUrl.protocol}//${endpointUrl.host}`
  const modelsUrl = `${baseOrigin}/api/models`

  await logDebug({
    message: "NewAPI models fetch dispatch",
    details: {
      endpoint: modelsUrl,
      provider: provider.id,
    },
  })

  const response = await fetch(modelsUrl, {
    method: "GET",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${authToken}`,
      ...(provider.userId ? { "New-Api-User": `Bearer ${provider.userId}` } : {}),
    },
  })

  const text = await response.text()
  let json: NewApiModelsResponse

  try {
    json = JSON.parse(text)
  } catch (error) {
    await logDebug({
      level: "error",
      message: "NewAPI models fetch parse failed",
      details: {
        body: text,
        error: error instanceof Error ? error.message : String(error),
      },
    })
    throw new Error("无法解析 NewAPI 模型列表响应")
  }

  if (!response.ok || !json.success) {
    await logDebug({
      level: "error",
      message: "NewAPI models fetch failed",
      details: {
        status: response.status,
        body: json,
      },
    })
    throw new Error(json.message || `NewAPI 获取模型失败，状态码 ${response.status}`)
  }

  await logDebug({
    message: "NewAPI models fetch completed",
    details: {
      status: response.status,
      channelCount: json.data ? Object.keys(json.data).length : 0,
    },
  })

  return json
}
