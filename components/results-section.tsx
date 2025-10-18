"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { ImageIcon, Download, Maximize2 } from "lucide-react"
import type { GenerationResult } from "@/lib/api-client"

interface ResultsSectionProps {
  results?: GenerationResult[]
}

export function ResultsSection({ results = [] }: ResultsSectionProps) {
  const [selectedImage, setSelectedImage] = useState<string | null>(null)

  const latestResult = results[0]

  const handleDownload = async (url: string, index: number) => {
    try {
      const response = await fetch(url)
      const blob = await response.blob()
      const downloadUrl = URL.createObjectURL(blob)
      const a = document.createElement("a")
      a.href = downloadUrl
      a.download = `generated-image-${index + 1}.png`
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      URL.revokeObjectURL(downloadUrl)
    } catch (error) {
      console.error("Download failed:", error)
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>生成结果</CardTitle>
          <CardDescription>{latestResult ? `使用 ${latestResult.provider} 生成` : "查看生成的图片"}</CardDescription>
        </CardHeader>
        <CardContent>
          {!latestResult || latestResult.images.length === 0 ? (
            <div className="flex min-h-[300px] items-center justify-center rounded-lg border border-dashed border-border bg-muted/20">
              <div className="flex flex-col items-center gap-2 text-center">
                <ImageIcon className="h-12 w-12 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">生成的图片将显示在这里</p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4">
              {latestResult.images.map((image, index) => (
                <div
                  key={index}
                  className="group relative aspect-square overflow-hidden rounded-lg border border-border"
                >
                  <img
                    src={image || "/placeholder.svg"}
                    alt={`生成的图片 ${index + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <div className="absolute inset-0 bg-black/60 opacity-0 transition-opacity group-hover:opacity-100">
                    <div className="flex h-full items-center justify-center gap-2">
                      <Button
                        variant="secondary"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setSelectedImage(image)}
                      >
                        <Maximize2 className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => handleDownload(image, index)}
                      >
                        <Download className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selectedImage} onOpenChange={() => setSelectedImage(null)}>
        <DialogContent className="max-w-4xl">
          <DialogTitle className="sr-only">生成图片预览</DialogTitle>
          {selectedImage && (
            <img src={selectedImage || "/placeholder.svg"} alt="预览" className="h-auto w-full rounded-lg" />
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
