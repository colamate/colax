export function describe(error: unknown): string {
  return error instanceof Error ? error.message : '操作失败'
}
