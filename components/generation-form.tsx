"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Switch } from "@/components/ui/switch"
import { Wand2 } from "lucide-react"
import { useProviderSettings } from "@/hooks/use-provider-settings"
import { useToast } from "@/hooks/use-toast"
import type { ProviderConfig } from "@/lib/providers"
import type { GenerationParams, GenerationResult } from "@/lib/api-client"

interface GenerationFormProps {
  mode: "img2img" | "txt2img"
  images?: File[]
  isGenerating: boolean
  onReset?: () => void
  resetSignal?: number
  onGenerate: (provider: ProviderConfig, params: GenerationParams) => Promise<GenerationResult>
}

export function GenerationForm({
  mode,
  images = [],
  isGenerating,
  onGenerate,
  onReset,
  resetSignal,
}: GenerationFormProps) {
  const { getEnabledProviders: getEnabledProviderSettings } = useProviderSettings()
  const { toast } = useToast()

  const [prompt, setPrompt] = useState("")
  const [selectedProvider, setSelectedProvider] = useState("fal")
  const [imageSize, setImageSize] = useState("1024x1024")
  const [numImages, setNumImages] = useState(1)
  const [seed, setSeed] = useState<number | undefined>()
  const [safetyChecker, setSafetyChecker] = useState(true)
  const [syncMode, setSyncMode] = useState(true)

  const providerOptions = useMemo(
    () => [
      { id: "fal", label: "FAL Queue" },
      { id: "openai", label: "OpenAI Images" },
      { id: "newapi", label: "NewAPI Images" },
    ],
    [],
  )

  const resetForm = useCallback(() => {
    const providers = getEnabledProviderSettings()
    setPrompt("")
    setImageSize("1024x1024")
    setNumImages(1)
    setSeed(undefined)
    setSafetyChecker(true)
    setSyncMode(true)
    setSelectedProvider((prev) => (providers.some((provider) => provider.id === prev) ? prev : providers[0]?.id || "fal"))
  }, [getEnabledProviderSettings])

  useEffect(() => {
    resetForm()
  }, [resetForm])

  useEffect(() => {
    if (resetSignal !== undefined) {
      resetForm()
    }
  }, [resetSignal, resetForm])

  const handleGenerate = async () => {
    const isImg2ImgMode = mode === "img2img"
    const hasImages = images.length > 0

    if (!prompt.trim() && !(isImg2ImgMode && hasImages)) {
      toast({
        title: "提示词不能为空",
        description: isImg2ImgMode
          ? "请输入提示词，或上传图片并保持提示为空以直接处理图片。"
          : "请输入描述你想要生成的图片",
        variant: "destructive",
      })
      return
    }

    const enabledProviders = getEnabledProviderSettings()
    const provider = enabledProviders.find((p) => p.id === selectedProvider)

    if (!provider) {
      toast({
        title: "供应商未配置",
        description: "请先在设置中配置并启用 AI 供应商",
        variant: "destructive",
      })
      return
    }

    if (isImg2ImgMode && !hasImages) {
      toast({
        title: "请先上传图片",
        description: "图片编辑模式需要至少上传一张图片",
        variant: "destructive",
      })
      return
    }

    await onGenerate(provider, {
      prompt,
      imageSize,
      numImages,
      seed,
      safetyChecker,
      syncMode,
      images: mode === "img2img" ? images : undefined,
    })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle>生成参数</CardTitle>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              resetForm()
              onReset?.()
            }}
          >
            重置
          </Button>
        </div>
        <CardDescription>{mode === "img2img" ? "配置图片编辑参数" : "配置文本生图参数"}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="prompt">提示词</Label>
          <Textarea
            id="prompt"
            placeholder="描述你想要生成的图片..."
            className="min-h-[100px] resize-none"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            maxLength={1000}
          />
          <p className="text-xs text-muted-foreground">{prompt.length} / 1000</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="provider">AI 供应商</Label>
            <Select value={selectedProvider} onValueChange={setSelectedProvider}>
              <SelectTrigger id="provider">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {providerOptions.map((provider) => (
                  <SelectItem key={provider.id} value={provider.id}>
                    {provider.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="size">图片尺寸</Label>
            <Select value={imageSize} onValueChange={setImageSize}>
              <SelectTrigger id="size">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1024x1024">1024 x 1024</SelectItem>
                <SelectItem value="1024x768">1024 x 768</SelectItem>
                <SelectItem value="768x1024">768 x 1024</SelectItem>
                <SelectItem value="512x512">512 x 512</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="num_images">生成数量</Label>
            <Input
              id="num_images"
              type="number"
              value={numImages}
              onChange={(e) => setNumImages(Number(e.target.value))}
              min="1"
              max="4"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="seed">随机种子</Label>
            <Input
              id="seed"
              type="number"
              placeholder="留空随机"
              value={seed || ""}
              onChange={(e) => setSeed(e.target.value ? Number(e.target.value) : undefined)}
            />
          </div>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="safety">安全检查</Label>
              <p className="text-xs text-muted-foreground">启用内容安全过滤</p>
            </div>
            <Switch id="safety" checked={safetyChecker} onCheckedChange={setSafetyChecker} />
          </div>

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label htmlFor="sync">同步模式</Label>
              <p className="text-xs text-muted-foreground">等待生成完成后返回结果</p>
            </div>
            <Switch id="sync" checked={syncMode} onCheckedChange={setSyncMode} />
          </div>
        </div>

        <Button className="w-full" size="lg" onClick={handleGenerate} disabled={isGenerating}>
          <Wand2 className="mr-2 h-4 w-4" />
          {isGenerating ? "生成中..." : "开始生成"}
        </Button>
      </CardContent>
    </Card>
  )
}
