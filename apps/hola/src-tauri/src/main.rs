// @name main.rs
// @description Hola src-tauri/src/main.rs 的Tauri 桌面端入口
// @author dbxiao@foxmail.com
// @design dbxiao@foxmail.com
// @writen llm with agents
// @copyright (c) colajs.com All rights reserved.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod local_runtime;

use tauri::RunEvent;

fn main() {
    let app = tauri::Builder::default()
        .manage(local_runtime::LocalRuntimeState::default())
        .invoke_handler(tauri::generate_handler![
            local_runtime::start_local_runtime,
            local_runtime::stop_local_runtime
        ])
        .build(tauri::generate_context!())
        .expect("failed to build Hola");

    app.run(|app_handle, event| {
        if matches!(event, RunEvent::Exit) {
            local_runtime::shutdown_on_exit(app_handle);
        }
    });
}
