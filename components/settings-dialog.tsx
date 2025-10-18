"use client"

import { useState, useEffect } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Switch } from "@/components/ui/switch"
import { Save, Eye, EyeOff } from "lucide-react"
import { useProviderSettings } from "@/hooks/use-provider-settings"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useTheme } from "next-themes"
import { useToast } from "@/hooks/use-toast"
import { fetchNewApiModels } from "@/lib/api-client"

interface SettingsDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function SettingsDialog({ open, onOpenChange }: SettingsDialogProps) {
  const { settings, updateProvider } = useProviderSettings()
  const [showFalKey, setShowFalKey] = useState(false)
  const [showOpenAIKey, setShowOpenAIKey] = useState(false)
  const [showNewApiKey, setShowNewApiKey] = useState(false)
  const [showNewApiToken, setShowNewApiToken] = useState(false)
  const [showNewApiUserId, setShowNewApiUserId] = useState(false)
  const { theme: activeTheme, setTheme } = useTheme()
  const [mounted, setMounted] = useState(false)
  const { toast } = useToast()

  const [falConfig, setFalConfig] = useState({
    apiKey: "",
    endpoint: "",
    enabled: false,
  })

  const [openaiConfig, setOpenaiConfig] = useState({
    apiKey: "",
    endpoint: "",
    enabled: false,
  })

  const [newapiConfig, setNewapiConfig] = useState({
    apiKey: "",
    endpoint: "",
    editEndpoint: "",
    userToken: "",
    userId: "",
    enabled: false,
  })

  const [newApiModels, setNewApiModels] = useState<Record<string, string[]>>({})
  const [isFetchingModels, setIsFetchingModels] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (settings) {
      setFalConfig({
        apiKey: settings.fal.apiKey,
        endpoint: settings.fal.endpoint,
        enabled: settings.fal.enabled,
      })
      setOpenaiConfig({
        apiKey: settings.openai.apiKey,
        endpoint: settings.openai.endpoint,
        enabled: settings.openai.enabled,
      })
      setNewapiConfig({
        apiKey: settings.newapi.apiKey,
        endpoint: settings.newapi.endpoint,
        editEndpoint: settings.newapi.editEndpoint || "",
        userToken: settings.newapi.userToken || "",
        userId: settings.newapi.userId || "",
        enabled: settings.newapi.enabled,
      })
    }
  }, [settings])

  const handleSaveFal = async () => {
    await updateProvider("fal", falConfig)
  }

  const handleSaveOpenAI = async () => {
    await updateProvider("openai", openaiConfig)
  }

  const handleSaveNewAPI = async () => {
    await updateProvider("newapi", newapiConfig)
  }

  const handleFetchModels = async () => {
    try {
      setIsFetchingModels(true)
      const response = await fetchNewApiModels({
        id: "newapi",
        name: "NewAPI Images",
        apiKey: newapiConfig.apiKey,
        endpoint: newapiConfig.endpoint,
        editEndpoint: newapiConfig.editEndpoint,
        userToken: newapiConfig.userToken,
        userId: newapiConfig.userId,
        enabled: newapiConfig.enabled,
      })
      setNewApiModels(response.data ?? {})
      toast({
        title: "获取成功",
        description: `共获取到 ${response.data ? Object.keys(response.data).length : 0} 个渠道`,
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : "获取模型列表失败"
      toast({
        title: "获取失败",
        description: message,
        variant: "destructive",
      })
    } finally {
      setIsFetchingModels(false)
    }
  }

  const currentTheme = mounted ? activeTheme ?? "system" : "system"

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>设置</DialogTitle>
          <DialogDescription>配置 AI 供应商和 API 密钥</DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-6">
          <div className="space-y-2">
            <Label htmlFor="theme-select">主题模式</Label>
            <Select value={currentTheme} onValueChange={setTheme}>
              <SelectTrigger id="theme-select" className="w-full justify-between">
                <SelectValue placeholder="选择主题模式" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="light">浅色模式</SelectItem>
                <SelectItem value="dark">深色模式</SelectItem>
                <SelectItem value="system">跟随系统</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">选择界面颜色样式或自动跟随系统。</p>
          </div>

          <Tabs defaultValue="fal" className="space-y-2">
            <TabsList className="grid w-full grid-cols-3">
              <TabsTrigger value="fal">FAL Queue</TabsTrigger>
              <TabsTrigger value="openai">OpenAI Images</TabsTrigger>
              <TabsTrigger value="newapi">NewAPI Images</TabsTrigger>
            </TabsList>

            <TabsContent value="fal" className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 p-4">
                <div className="space-y-0.5">
                  <Label className="text-base">启用 FAL Queue</Label>
                  <p className="text-sm text-muted-foreground">使用 FAL 进行图片生成</p>
                </div>
                <Switch
                  checked={falConfig.enabled}
                  onCheckedChange={(checked) => setFalConfig({ ...falConfig, enabled: checked })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="fal-key">FAL API Key</Label>
                <div className="relative">
                  <Input
                    id="fal-key"
                    type={showFalKey ? "text" : "password"}
                    placeholder="输入你的 FAL API Key"
                    value={falConfig.apiKey}
                    onChange={(e) => setFalConfig({ ...falConfig, apiKey: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full"
                    onClick={() => setShowFalKey(!showFalKey)}
                  >
                    {showFalKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="fal-endpoint">API 端点</Label>
                <Input
                  id="fal-endpoint"
                  placeholder="https://queue.fal.run/fal-ai/flux/dev"
                  value={falConfig.endpoint}
                  onChange={(e) => setFalConfig({ ...falConfig, endpoint: e.target.value })}
                />
              </div>

              <Button className="w-full" onClick={handleSaveFal}>
                <Save className="mr-2 h-4 w-4" />
                保存配置
              </Button>
            </TabsContent>

            <TabsContent value="openai" className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 p-4">
                <div className="space-y-0.5">
                  <Label className="text-base">启用 OpenAI Images</Label>
                  <p className="text-sm text-muted-foreground">使用 OpenAI 进行图片生成</p>
                </div>
                <Switch
                  checked={openaiConfig.enabled}
                  onCheckedChange={(checked) => setOpenaiConfig({ ...openaiConfig, enabled: checked })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="openai-key">OpenAI API Key</Label>
                <div className="relative">
                  <Input
                    id="openai-key"
                    type={showOpenAIKey ? "text" : "password"}
                    placeholder="输入你的 OpenAI API Key"
                    value={openaiConfig.apiKey}
                    onChange={(e) => setOpenaiConfig({ ...openaiConfig, apiKey: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full"
                    onClick={() => setShowOpenAIKey(!showOpenAIKey)}
                  >
                    {showOpenAIKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="openai-endpoint">API 端点</Label>
                <Input
                  id="openai-endpoint"
                  placeholder="https://api.openai.com/v1/images/generations"
                  value={openaiConfig.endpoint}
                  onChange={(e) => setOpenaiConfig({ ...openaiConfig, endpoint: e.target.value })}
                />
              </div>

              <Button className="w-full" onClick={handleSaveOpenAI}>
                <Save className="mr-2 h-4 w-4" />
                保存配置
              </Button>
            </TabsContent>

            <TabsContent value="newapi" className="space-y-4">
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/50 p-4">
                <div className="space-y-0.5">
                  <Label className="text-base">启用 NewAPI</Label>
                  <p className="text-sm text-muted-foreground">使用 NewAPI 的图像生成与编辑接口</p>
                </div>
                <Switch
                  checked={newapiConfig.enabled}
                  onCheckedChange={(checked) => setNewapiConfig({ ...newapiConfig, enabled: checked })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="newapi-key">NewAPI API Key</Label>
                <div className="relative">
                  <Input
                    id="newapi-key"
                    type={showNewApiKey ? "text" : "password"}
                    placeholder="输入你的 NewAPI API Key"
                    value={newapiConfig.apiKey}
                    onChange={(e) => setNewapiConfig({ ...newapiConfig, apiKey: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full"
                    onClick={() => setShowNewApiKey(!showNewApiKey)}
                  >
                    {showNewApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="newapi-endpoint">生成端点</Label>
                <Input
                  id="newapi-endpoint"
                  placeholder="https://your-newapi-host/v1/images/generations"
                  value={newapiConfig.endpoint}
                  onChange={(e) => setNewapiConfig({ ...newapiConfig, endpoint: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="newapi-edit-endpoint">编辑端点</Label>
                <Input
                  id="newapi-edit-endpoint"
                  placeholder="https://your-newapi-host/v1/images/edits"
                  value={newapiConfig.editEndpoint}
                  onChange={(e) => setNewapiConfig({ ...newapiConfig, editEndpoint: e.target.value })}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="newapi-user-token">用户 Token（可选）</Label>
                <div className="relative">
                  <Input
                    id="newapi-user-token"
                    type={showNewApiToken ? "text" : "password"}
                    placeholder="留空则使用 API Key"
                    value={newapiConfig.userToken}
                    onChange={(e) => setNewapiConfig({ ...newapiConfig, userToken: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full"
                    onClick={() => setShowNewApiToken(!showNewApiToken)}
                  >
                    {showNewApiToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="newapi-user-id">用户 ID（可选）</Label>
                <div className="relative">
                  <Input
                    id="newapi-user-id"
                    type={showNewApiUserId ? "text" : "password"}
                    placeholder="部分环境需要传入 User ID"
                    value={newapiConfig.userId}
                    onChange={(e) => setNewapiConfig({ ...newapiConfig, userId: e.target.value })}
                  />
                  <Button
                    variant="ghost"
                    size="icon"
                    className="absolute right-0 top-0 h-full"
                    onClick={() => setShowNewApiUserId(!showNewApiUserId)}
                  >
                    {showNewApiUserId ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </Button>
                </div>
              </div>

              <Button className="w-full" onClick={handleSaveNewAPI}>
                <Save className="mr-2 h-4 w-4" />
                保存配置
              </Button>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label>可用模型</Label>
                  <Button variant="outline" size="sm" onClick={handleFetchModels} disabled={isFetchingModels}>
                    {isFetchingModels ? "获取中..." : "获取模型列表"}
                  </Button>
                </div>
                {Object.keys(newApiModels).length === 0 ? (
                  <p className="text-xs text-muted-foreground">点击上方按钮加载模型列表。</p>
                ) : (
                  <div className="max-h-40 space-y-2 overflow-y-auto rounded-md border border-border p-3 text-xs">
                    {Object.entries(newApiModels).map(([channelId, models]) => (
                      <div key={channelId} className="space-y-1">
                        <p className="font-medium">渠道 {channelId}</p>
                        <p className="text-muted-foreground">{models.join(", ") || "暂无模型"}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </div>
      </DialogContent>
    </Dialog>
  )
}
