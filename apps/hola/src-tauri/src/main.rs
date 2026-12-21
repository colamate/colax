// @name main.rs
// @description Hola src-tauri/src/main.rs 的Tauri 桌面端入口
// @author dbxiao@foxmail.com
// @design dbxiao@foxmail.com
// @writen llm with agents
// @copyright (c) colajs.com All rights reserved.

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("failed to launch Hola");
}
