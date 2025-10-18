export interface UploadedImage {
  id: string
  file: File
  preview: string
  width: number
  height: number
}

export async function resizeImage(file: File, maxSize = 2048): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    const url = URL.createObjectURL(file)

    img.onload = () => {
      URL.revokeObjectURL(url)

      let { width, height } = img

      if (width > maxSize || height > maxSize) {
        if (width > height) {
          height = (height / width) * maxSize
          width = maxSize
        } else {
          width = (width / height) * maxSize
          height = maxSize
        }
      }

      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height

      const ctx = canvas.getContext("2d")
      if (!ctx) {
        reject(new Error("Failed to get canvas context"))
        return
      }

      ctx.drawImage(img, 0, 0, width, height)

      canvas.toBlob(
        (blob) => {
          if (blob) {
            resolve(blob)
          } else {
            reject(new Error("Failed to create blob"))
          }
        },
        file.type,
        0.9,
      )
    }

    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error("Failed to load image"))
    }

    img.src = url
  })
}

export async function processImageFile(file: File): Promise<UploadedImage> {
  const resizedBlob = await resizeImage(file)
  const resizedFile = new File([resizedBlob], file.name, { type: file.type })

  return new Promise((resolve, reject) => {
    const img = new Image()
    img.crossOrigin = "anonymous"
    const preview = URL.createObjectURL(resizedFile)

    img.onload = () => {
      resolve({
        id: Math.random().toString(36).substring(7),
        file: resizedFile,
        preview,
        width: img.width,
        height: img.height,
      })
    }

    img.onerror = () => {
      URL.revokeObjectURL(preview)
      reject(new Error("Failed to load image"))
    }

    img.src = preview
  })
}

export function validateImageFile(file: File): string | null {
  const validTypes = ["image/png", "image/jpeg", "image/jpg", "image/webp"]
  if (!validTypes.includes(file.type)) {
    return "不支持的文件格式。请上传 PNG、JPG 或 WEBP 格式的图片。"
  }

  const maxSize = 10 * 1024 * 1024 // 10MB
  if (file.size > maxSize) {
    return "文件大小超过 10MB 限制。"
  }

  return null
}
