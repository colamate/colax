# Hub UI 自动化说明

`hub.spec.ts` 通过 `page.route('**/colax-api/**')` 拦截同源接口并使用内存状态 mock，运行不依赖真实 Server 或数据库。

## 前置条件

```sh
pnpm --filter @colax/hub install
pnpm --filter @colax/hub test:ui:install   # 首次安装 Playwright Chromium
```

## 执行

```sh
pnpm --filter @colax/hub dev               # 另一个终端启动 127.0.0.1:5178
pnpm --filter @colax/hub test:ui
```

用户态通过注入 `colax.auth.v1` Cookie 模拟，管理员态通过 `/manager/auth/login` 获取独立 JWT 并存入 `colax.hub.manager.v1`，两类身份严格隔离。
