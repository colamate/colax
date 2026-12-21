/**
 * @name registry.ts
 * @description 客户端插件注册表：持有贡献点条目、插件生命周期与快照缓存。
 * @author dbxiao@foxmail.com
 * @design dbxiao@foxmail.com
 * @writen llm with agents
 * @copyright (c) colajs.com All rights reserved.
 */

import type {
  AnyContribution,
  ContributionFor,
  ContributionPoint,
  PluginContext,
  PluginDefinition,
  PluginErrorRecord,
} from '@widget/plugins/types'

interface StoredContribution {
  readonly contribution: AnyContribution
  readonly pluginId: string
  readonly sequence: number
}

interface ActivePlugin {
  readonly definition: PluginDefinition
  readonly disposers: Array<() => void>
  readonly cleanup: (() => void) | undefined
}

function orderOf(contribution: AnyContribution): number {
  return contribution.order ?? 0
}

function priorityOf(contribution: AnyContribution): number {
  return contribution.priority ?? 0
}

function compareContributions(left: StoredContribution, right: StoredContribution): number {
  return (
    orderOf(left.contribution) - orderOf(right.contribution) ||
    priorityOf(left.contribution) - priorityOf(right.contribution) ||
    left.sequence - right.sequence
  )
}

/**
 * 客户端插件注册表：持有贡献点条目、插件生命周期与快照缓存。
 *
 * - 插件同步激活；激活过程中抛错会回滚该插件已注册条目并记录诊断；
 * - 同一贡献点重复 id 注册失败，避免隐式覆盖；
 * - `getContributions` 在内容未变化时返回同一引用，供 React useSyncExternalStore 消费。
 */
export class PluginRegistry {
  private readonly contributions = new Map<ContributionPoint, Map<string, StoredContribution>>()
  private readonly active = new Map<string, ActivePlugin>()
  private readonly listeners = new Set<() => void>()
  private readonly snapshots = new Map<
    ContributionPoint,
    { revision: number; items: AnyContribution[] }
  >()
  private readonly revisions = new Map<ContributionPoint, number>()
  private readonly errorList: PluginErrorRecord[] = []
  private sequence = 0

  /** 订阅任意贡献点或插件状态变化，返回取消订阅函数。 */
  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  /** 返回已激活插件 id 列表（按激活顺序）。 */
  activePluginIds(): string[] {
    return [...this.active.keys()]
  }

  /** 返回激活失败记录（只读副本）。 */
  errors(): PluginErrorRecord[] {
    return [...this.errorList]
  }

  /**
   * 激活插件并注册其贡献。
   *
   * @returns 激活成功返回 true；抛错时回滚并记录错误返回 false
   */
  activate(definition: PluginDefinition): boolean {
    if (this.active.has(definition.id)) {
      this.recordError(definition.id, `插件已激活：${definition.id}`)
      return false
    }
    const disposers: Array<() => void> = []
    const context: PluginContext = {
      register: (point, contribution) =>
        this.register(point, contribution, definition.id, disposers),
    }
    let cleanup: (() => void) | undefined
    try {
      const result = definition.activate(context)
      cleanup = typeof result === 'function' ? result : undefined
    } catch (caught) {
      for (const dispose of [...disposers].reverse()) dispose()
      this.recordError(definition.id, caught instanceof Error ? caught.message : String(caught))
      return false
    }
    this.active.set(definition.id, { definition, disposers, cleanup })
    this.emit()
    return true
  }

  /** 停用插件，移除其全部贡献并执行清理函数。 */
  dispose(pluginId: string): boolean {
    const plugin = this.active.get(pluginId)
    if (plugin === undefined) return false
    this.active.delete(pluginId)
    for (const dispose of [...plugin.disposers].reverse()) dispose()
    try {
      plugin.cleanup?.()
    } catch (caught) {
      this.recordError(pluginId, caught instanceof Error ? caught.message : String(caught))
    }
    this.emit()
    return true
  }

  /**
   * 读取某贡献点按 order/priority/注册顺序排序后的条目。
   *
   * @returns 内容未变化时复用同一数组引用，变化后返回新数组
   */
  getContributions<K extends ContributionPoint>(point: K): readonly ContributionFor<K>[] {
    const revision = this.revisions.get(point) ?? 0
    const cached = this.snapshots.get(point)
    if (cached !== undefined && cached.revision === revision) {
      return cached.items as unknown as readonly ContributionFor<K>[]
    }
    const stored = this.contributions.get(point)
    const sorted: StoredContribution[] =
      stored === undefined ? [] : [...stored.values()].sort(compareContributions)
    const items = sorted.map((entry) => entry.contribution) as unknown as ContributionFor<K>[]
    this.snapshots.set(point, { revision, items })
    return items
  }

  private register<K extends ContributionPoint>(
    point: K,
    contribution: ContributionFor<K>,
    pluginId: string,
    disposers: Array<() => void>,
  ): () => void {
    const group = this.contributions.get(point) ?? new Map<string, StoredContribution>()
    if (group.has(contribution.id)) {
      throw new Error(`贡献点 ${point} 已存在 id：${contribution.id}`)
    }
    const stored: StoredContribution = {
      contribution,
      pluginId,
      sequence: this.sequence++,
    }
    group.set(contribution.id, stored)
    this.contributions.set(point, group)
    this.touch(point)
    let disposed = false
    const dispose = (): void => {
      if (disposed) return
      disposed = true
      group.delete(contribution.id)
      this.touch(point)
    }
    disposers.push(dispose)
    return dispose
  }

  private touch(point: ContributionPoint): void {
    this.revisions.set(point, (this.revisions.get(point) ?? 0) + 1)
    this.emit()
  }

  private emit(): void {
    for (const listener of this.listeners) listener()
  }

  private recordError(pluginId: string, message: string): void {
    this.errorList.push({ pluginId, message })
  }
}
