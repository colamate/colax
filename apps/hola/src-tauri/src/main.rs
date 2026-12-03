// Copyright (c) 2026 Colax. All rights reserved.
// Author: AI
// Design By: dbxiao
// Write By: AI

#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    tauri::Builder::default()
        .run(tauri::generate_context!())
        .expect("failed to launch Hola");
}
