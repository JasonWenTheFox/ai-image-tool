"use client"

import type React from "react"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Clock, Trash2, Eye } from "lucide-react"
import type { GenerationResult } from "@/lib/api-client"
import { useToast } from "@/hooks/use-toast"

interface HistorySectionProps {
  history?: GenerationResult[]
  onHistoryChange?: () => void
  onClearHistory?: () => Promise<void> | void
  onDeleteHistory?: (id: string) => Promise<void> | void
}

export function HistorySection({ history = [], onHistoryChange, onClearHistory, onDeleteHistory }: HistorySectionProps) {
  const [selectedResult, setSelectedResult] = useState<GenerationResult | null>(null)
  const { toast } = useToast()

  const handleDelete = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    try {
      if (onDeleteHistory) {
        await onDeleteHistory(id)
      }
      onHistoryChange?.()
      toast({
        title: "删除成功",
        description: "历史记录已删除",
      })
    } catch (error) {
      toast({
        title: "删除失败",
        description: "无法删除历史记录",
        variant: "destructive",
      })
    }
  }

  const handleClearAll = async () => {
    try {
      if (onClearHistory) {
        await onClearHistory()
      }
      setSelectedResult(null)
      onHistoryChange?.()
      toast({
        title: "清空成功",
        description: "所有历史记录已清空",
      })
    } catch (error) {
      toast({
        title: "清空失败",
        description: "无法清空历史记录",
        variant: "destructive",
      })
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>历史记录</CardTitle>
              <CardDescription>最近 20 条生成记录 ({history.length})</CardDescription>
            </div>
            {history.length > 0 && (
              <Button variant="ghost" size="sm" onClick={handleClearAll}>
                清空
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {history.length === 0 ? (
            <div className="flex min-h-[200px] items-center justify-center rounded-lg border border-dashed border-border bg-muted/20">
              <div className="flex flex-col items-center gap-2 text-center">
                <Clock className="h-8 w-8 text-muted-foreground" />
                <p className="text-sm text-muted-foreground">暂无历史记录</p>
              </div>
            </div>
          ) : (
            <ScrollArea className="h-[400px] pr-4">
              <div className="space-y-2">
                {history.map((item) => (
                  <div
                    key={item.id}
                    className="group flex cursor-pointer items-center gap-3 rounded-lg border border-border bg-card p-3 transition-colors hover:bg-accent"
                    onClick={() => setSelectedResult(item)}
                  >
                    <div className="h-12 w-12 flex-shrink-0 overflow-hidden rounded border border-border">
                      {item.images[0] ? (
                        <img
                          src={item.images[0] || "/placeholder.svg"}
                          alt="预览"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center bg-muted">
                          <Clock className="h-4 w-4 text-muted-foreground" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{item.params.prompt}</p>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <span>{item.provider}</span>
                        <span>•</span>
                        <span>{new Date(item.timestamp).toLocaleString("zh-CN")}</span>
                      </div>
                    </div>
                    <div className="flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                      <Button variant="ghost" size="icon" className="h-8 w-8">
                        <Eye className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={(e) => handleDelete(item.id, e)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <Dialog open={!!selectedResult} onOpenChange={() => setSelectedResult(null)}>
        <DialogContent className="max-w-4xl">
          <DialogTitle className="sr-only">生成记录详情</DialogTitle>
          {selectedResult && (
            <div className="space-y-4">
              <div>
                <h3 className="text-lg font-semibold">提示词</h3>
                <p className="text-sm text-muted-foreground">{selectedResult.params.prompt}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                {selectedResult.images.map((image, index) => (
                  <img
                    key={index}
                    src={image || "/placeholder.svg"}
                    alt={`生成的图片 ${index + 1}`}
                    className="h-auto w-full rounded-lg"
                  />
                ))}
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
