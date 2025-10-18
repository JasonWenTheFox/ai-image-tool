export interface Task<T = unknown> {
  id: string
  name: string
  execute: () => Promise<T>
  status: "pending" | "running" | "completed" | "failed"
  result?: T
  error?: string
  createdAt: number
  startedAt?: number
  completedAt?: number
}

export class TaskQueue {
  private queue: Task[] = []
  private running: Task[] = []
  private maxConcurrent: number
  private listeners: Set<() => void> = new Set()

  constructor(maxConcurrent = 2) {
    this.maxConcurrent = maxConcurrent
  }

  addTask<T>(name: string, execute: () => Promise<T>): Task<T> {
    const task: Task<T> = {
      id: Math.random().toString(36).substring(7),
      name,
      execute,
      status: "pending",
      createdAt: Date.now(),
    }

    this.queue.push(task as Task)
    this.notifyListeners()
    this.processQueue()

    return task
  }

  private async processQueue(): Promise<void> {
    while (this.running.length < this.maxConcurrent && this.queue.length > 0) {
      const task = this.queue.shift()
      if (!task) break

      task.status = "running"
      task.startedAt = Date.now()
      this.running.push(task)
      this.notifyListeners()

      try {
        task.result = await task.execute()
        task.status = "completed"
      } catch (error) {
        task.status = "failed"
        task.error = error instanceof Error ? error.message : "Unknown error"
      } finally {
        task.completedAt = Date.now()
        this.running = this.running.filter((t) => t.id !== task.id)
        this.notifyListeners()
        this.processQueue()
      }
    }
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  private notifyListeners(): void {
    this.listeners.forEach((listener) => listener())
  }

  getStatus() {
    return {
      pending: this.queue.length,
      running: this.running.length,
      tasks: [...this.running, ...this.queue],
    }
  }
}
