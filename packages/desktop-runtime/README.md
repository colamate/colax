# @colax/desktop-runtime

桌面本地运行时打包时的依赖聚合包：把 DeepSeek Harness 与 Hola 自研插件一起部署到
`apps/hola/src-tauri/resources/runtime`，供 Tauri sidecar 启动本地 SQLite 服务与 Harness Host。
该包自身没有源码或构建产物，只声明运行时依赖。
