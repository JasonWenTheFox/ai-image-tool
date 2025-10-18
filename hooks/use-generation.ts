"use client"

import { useState, useCallback, useEffect } from "react"
import { generateImages, type GenerationParams, type GenerationResult } from "@/lib/api-client"
import type { ProviderConfig } from "@/lib/providers"
import { loadProviderSettings } from "@/lib/providers"
import { useToast } from "@/hooks/use-toast"
import {
  saveToHistory,
  loadHistory,
  clearHistory as clearHistoryStore,
  deleteFromHistory as deleteFromHistoryStore,
} from "@/lib/db"
import { useTaskQueue } from "@/hooks/use-task-queue"

export function useGeneration() {
  const [isGenerating, setIsGenerating] = useState(false)
  const [results, setResults] = useState<GenerationResult[]>([])
  const [history, setHistory] = useState<GenerationResult[]>([])
  const { toast } = useToast()
  const { addTask, pending, running } = useTaskQueue(2)

  useEffect(() => {
    loadHistory().then(setHistory).catch(console.error)
  }, [])

  const generate = useCallback(
    async (provider: ProviderConfig, params: GenerationParams): Promise<GenerationResult> => {
      const providerId = provider.id
      const result: GenerationResult = {
        id: Math.random().toString(36).substring(7),
        images: [],
        provider: provider.name,
        params,
        timestamp: Date.now(),
        status: "success",
      }

      addTask(`生成图片: ${params.prompt.substring(0, 30)}...`, async () => {
        setIsGenerating(true)

        try {
          const latestSettings = await loadProviderSettings()
          const latestProvider =
            latestSettings[providerId as keyof typeof latestSettings] ?? provider
          result.provider = latestProvider.name

          const images = await generateImages(latestProvider, params)
          result.images = images
          result.status = "success"

          setResults((prev) => [result, ...prev])
          setHistory((prev) => [result, ...prev.slice(0, 19)])

          await saveToHistory(result)

          toast({
            title: "生成成功",
            description: `成功生成 ${images.length} 张图片`,
          })

          return result
        } catch (error) {
          result.status = "error"
          result.error = error instanceof Error ? error.message : "Unknown error"

          setResults((prev) => [result, ...prev])

          toast({
            title: "生成失败",
            description: result.error,
            variant: "destructive",
          })

          throw error
        } finally {
          setIsGenerating(false)
        }
      })

      return result
    },
    [toast, addTask],
  )

  const clearResults = useCallback(() => {
    setResults([])
  }, [])

  const clearHistory = useCallback(async () => {
    setHistory([])
    await clearHistoryStore()
  }, [])

  const deleteHistoryItem = useCallback(async (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id))
    await deleteFromHistoryStore(id)
  }, [])

  return {
    isGenerating,
    results,
    history,
    generate,
    clearResults,
    clearHistory,
    deleteHistoryItem,
    queueStatus: { pending, running },
  }
}
