// @name local_runtime.rs
// @description Hola 本地 SQLite 运行时 sidecar 的启动、健康检查与退出清理。
// @author dbxiao@foxmail.com
// @design dbxiao@foxmail.com
// @writen ai with agents
// @copyright (c) colajs.com All rights reserved.

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::process::{Child, Command, Stdio};
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, State};

/// 本地运行时状态：当前 child 进程与监听端口。
#[derive(Default)]
pub struct LocalRuntimeState {
    child: Mutex<Option<Child>>,
    port: Mutex<Option<u16>>,
    cloud_api_base: Mutex<String>,
}

/// 返回给前端的本地运行时信息。
#[derive(serde::Serialize)]
pub struct LocalRuntimeInfo {
    #[serde(rename = "apiBase")]
    api_base: String,
    #[serde(rename = "dataDir")]
    data_dir: String,
}

fn reserve_port() -> Result<u16, String> {
    let listener = TcpListener::bind(("127.0.0.1", 0)).map_err(|err| err.to_string())?;
    let port = listener.local_addr().map_err(|err| err.to_string())?.port();
    drop(listener);
    Ok(port)
}

fn wait_until_ready(port: u16, timeout: Duration) -> bool {
    let deadline = Instant::now() + timeout;
    while Instant::now() < deadline {
        let address: std::net::SocketAddr = format!("127.0.0.1:{port}")
            .parse()
            .expect("loopback address must parse");
        if let Ok(mut stream) = TcpStream::connect_timeout(&address, Duration::from_millis(300)) {
            let request = format!(
                "GET /healthz HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
            );
            if stream.write_all(request.as_bytes()).is_ok() {
                let mut buffer = [0u8; 128];
                if let Ok(size) = stream.read(&mut buffer) {
                    let response = String::from_utf8_lossy(&buffer[..size]);
                    if response.contains("200 OK") || response.starts_with("HTTP/1.1 200") {
                        return true;
                    }
                }
            }
        }
        thread::sleep(Duration::from_millis(200));
    }
    false
}

fn resolve_runtime_root(app: &AppHandle) -> Result<PathBuf, String> {
    let resource_dir = app.path().resource_dir().map_err(|err| err.to_string())?;
    let candidates = [
        resource_dir.join("runtime"),
        resource_dir.join("resources").join("runtime"),
    ];
    if let Some(found) = candidates.iter().find(|candidate| candidate.exists()) {
        return Ok(found.clone());
    }
    Err(format!(
        "未找到桌面本地运行时资源：{}。请先执行桌面运行时准备脚本后再打包。",
        candidates[0].display()
    ))
}

fn stop_child(state: &LocalRuntimeState) {
    if let Ok(mut guard) = state.child.lock() {
        if let Some(mut child) = guard.take() {
            let _ = child.kill();
            let _ = child.wait();
        }
    }
    if let Ok(mut port) = state.port.lock() {
        *port = None;
    }
    if let Ok(mut cloud) = state.cloud_api_base.lock() {
        cloud.clear();
    }
}

/// 启动本地 SQLite Server sidecar；重复调用会复用已运行的实例。
#[tauri::command]
pub fn start_local_runtime(
    app: AppHandle,
    state: State<'_, LocalRuntimeState>,
    cloud_api_base: Option<String>,
) -> Result<LocalRuntimeInfo, String> {
    let cloud_base = cloud_api_base.clone().unwrap_or_default();
    if let Ok(port) = state.port.lock() {
        if let Some(existing) = *port {
            let same_cloud = state
                .cloud_api_base
                .lock()
                .map(|saved| *saved == cloud_base)
                .unwrap_or(false);
            if same_cloud {
                let data_dir = app
                    .path()
                    .app_data_dir()
                    .map_err(|err| err.to_string())?
                    .join("local-data");
                return Ok(LocalRuntimeInfo {
                    api_base: format!("http://127.0.0.1:{existing}"),
                    data_dir: data_dir.display().to_string(),
                });
            }
        }
    }

    stop_child(&state);
    let runtime_root = resolve_runtime_root(&app)?;
    let node_bin = runtime_root.join("bin").join("node");
    let entry = runtime_root.join("server").join("dist").join("index.js");
    if !node_bin.exists() {
        return Err(format!(
            "未找到随包 Node 运行时：{}；请先执行桌面运行时准备脚本。",
            node_bin.display()
        ));
    }
    if !entry.exists() {
        return Err(format!(
            "未找到本地 Server 入口：{}；请先构建 Server 并准备运行时资源。",
            entry.display()
        ));
    }

    let app_data = app.path().app_data_dir().map_err(|err| err.to_string())?;
    let data_dir = app_data.join("local-data");
    let dsh_home = app_data.join("dsh-users");
    std::fs::create_dir_all(&data_dir).map_err(|err| err.to_string())?;
    std::fs::create_dir_all(&dsh_home).map_err(|err| err.to_string())?;
    let sqlite_path = data_dir.join("hola.sqlite");
    let port = reserve_port()?;

    // 随包 `dsh` 启动脚本以 `#!/usr/bin/env node` 解析 Node；把运行时 bin 提到 PATH 最前，
    // 避免用户机器未安装 Node 时本地 Harness Host 无法启动。
    let mut path_entries = vec![runtime_root.join("bin")];
    path_entries.extend(std::env::split_paths(
        &std::env::var_os("PATH").unwrap_or_default(),
    ));
    let runtime_path =
        std::env::join_paths(path_entries).map_err(|err| format!("无法设置运行时 PATH：{err}"))?;

    let mut command = Command::new(&node_bin);
    command
        .arg(&entry)
        .current_dir(&runtime_root)
        .env("PATH", runtime_path)
        .env("NODE_ENV", "production")
        .env("HOST", "127.0.0.1")
        .env("PORT", port.to_string())
        .env("STORAGE_DRIVER", "sqlite")
        .env("SQLITE_PATH", sqlite_path.display().to_string())
        .env("COLAX_RUNTIME_ROOT", runtime_root.display().to_string())
        .env("DSH_HOME_ROOT", dsh_home.display().to_string())
        .env("DSH_LAUNCHER", "process")
        .env(
            "HOLA_SESSION_WORKSPACE_ROOT",
            data_dir.join("workspaces").display().to_string(),
        )
        .env("CLOUD_API_BASE", &cloud_base)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null());

    let child = command
        .spawn()
        .map_err(|err| format!("无法启动本地 Server：{err}"))?;
    if let Ok(mut guard) = state.child.lock() {
        *guard = Some(child);
    } else {
        return Err("本地运行时状态不可用".to_string());
    }

    if !wait_until_ready(port, Duration::from_secs(20)) {
        stop_child(&state);
        return Err("本地 Server 启动超时，请检查端口占用或运行时资源".to_string());
    }

    if let Ok(mut guard) = state.port.lock() {
        *guard = Some(port);
    }
    if let Ok(mut guard) = state.cloud_api_base.lock() {
        *guard = cloud_base;
    }
    Ok(LocalRuntimeInfo {
        api_base: format!("http://127.0.0.1:{port}"),
        data_dir: data_dir.display().to_string(),
    })
}

/// 停止本地 SQLite Server sidecar。
#[tauri::command]
pub fn stop_local_runtime(state: State<'_, LocalRuntimeState>) {
    stop_child(&state);
}

/// 应用退出时兜底清理 sidecar，避免残留本地 Node 进程。
pub fn shutdown_on_exit(app: &AppHandle) {
    if let Some(state) = app.try_state::<LocalRuntimeState>() {
        stop_child(&state);
    }
}
