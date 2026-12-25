// @name webcli.rs
// @description Hola 桌面端 WebCli_PRO Chrome 扩展安装与打开扩展页命令。
// @author dbxiao@foxmail.com
// @design dbxiao@foxmail.com
// @writen llm with agents
// @copyright (c) colajs.com All rights reserved.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use tauri::{AppHandle, Manager};

/// 返回给前端的 WebCli_PRO 扩展安装信息。
#[derive(serde::Serialize)]
pub struct WebcliInstallInfo {
    #[serde(rename = "extensionDir")]
    extension_dir: String,
    #[serde(rename = "sourceDir")]
    source_dir: String,
    installed: bool,
    #[serde(rename = "openedChrome")]
    opened_chrome: bool,
    revealed: bool,
}

fn copy_dir_all(source: &Path, destination: &Path) -> Result<(), String> {
    fs::create_dir_all(destination).map_err(|err| err.to_string())?;
    for entry in fs::read_dir(source).map_err(|err| err.to_string())? {
        let entry = entry.map_err(|err| err.to_string())?;
        let file_type = entry.file_type().map_err(|err| err.to_string())?;
        let target = destination.join(entry.file_name());
        if file_type.is_dir() {
            copy_dir_all(&entry.path(), &target)?;
        } else {
            fs::copy(entry.path(), &target).map_err(|err| err.to_string())?;
        }
    }
    Ok(())
}

fn resolve_extension_source(app: &AppHandle) -> Result<PathBuf, String> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Ok(resource_dir) = app.path().resource_dir() {
        candidates.push(
            resource_dir
                .join("runtime")
                .join("chrome-plugin")
                .join("webcli")
                .join("extension"),
        );
        candidates.push(
            resource_dir
                .join("resources")
                .join("runtime")
                .join("chrome-plugin")
                .join("webcli")
                .join("extension"),
        );
    }
    if let Ok(current) = std::env::current_dir() {
        candidates.push(
            current
                .join("..")
                .join("..")
                .join("packages")
                .join("chrome-plugin")
                .join("webcli")
                .join("extension"),
        );
        candidates.push(
            current
                .join("..")
                .join("..")
                .join("..")
                .join("packages")
                .join("chrome-plugin")
                .join("webcli")
                .join("extension"),
        );
        candidates.push(
            current
                .join("packages")
                .join("chrome-plugin")
                .join("webcli")
                .join("extension"),
        );
    }
    candidates
        .into_iter()
        .find(|candidate| candidate.join("manifest.json").exists())
        .ok_or_else(|| "未找到 WebCli_PRO 扩展资源，请先准备桌面运行时".to_string())
}

fn extension_install_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let data_dir = app.path().app_data_dir().map_err(|err| err.to_string())?;
    Ok(data_dir
        .join("chrome-plugin")
        .join("webcli")
        .join("extension"))
}

fn open_chrome_extensions_impl() -> bool {
    #[cfg(target_os = "macos")]
    {
        for app_name in [
            "Google Chrome",
            "Chromium",
            "Microsoft Edge",
            "Brave Browser",
        ] {
            if Command::new("open")
                .args(["-a", app_name, "chrome://extensions"])
                .status()
                .map(|status| status.success())
                .unwrap_or(false)
            {
                return true;
            }
        }
        false
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("cmd")
            .args(["/C", "start", "", "chrome", "chrome://extensions"])
            .status()
            .map(|status| status.success())
            .unwrap_or(false)
    }
    #[cfg(target_os = "linux")]
    {
        for binary in ["google-chrome", "chromium", "chromium-browser", "microsoft-edge"] {
            if Command::new(binary)
                .arg("chrome://extensions")
                .status()
                .map(|status| status.success())
                .unwrap_or(false)
            {
                return true;
            }
        }
        false
    }
}

fn reveal_path_impl(path: &Path) -> bool {
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .args(["-R", &path.display().to_string()])
            .status()
            .map(|status| status.success())
            .unwrap_or(false)
    }
    #[cfg(target_os = "windows")]
    {
        Command::new("explorer")
            .arg(format!("/select,{}", path.display()))
            .status()
            .map(|status| status.success())
            .unwrap_or(false)
    }
    #[cfg(target_os = "linux")]
    {
        let parent = path.parent().unwrap_or(path);
        Command::new("xdg-open")
            .arg(parent)
            .status()
            .map(|status| status.success())
            .unwrap_or(false)
    }
}

/// 读取本地扩展安装信息（不复制文件）。
#[tauri::command]
pub fn webcli_install_info(app: AppHandle) -> Result<WebcliInstallInfo, String> {
    let source = resolve_extension_source(&app)?;
    let destination = extension_install_dir(&app)?;
    Ok(WebcliInstallInfo {
        extension_dir: destination.display().to_string(),
        source_dir: source.display().to_string(),
        installed: destination.join("manifest.json").exists(),
        opened_chrome: false,
        revealed: false,
    })
}

/// 复制扩展资源到应用数据目录，并尝试打开 Chrome 扩展页与文件夹。
#[tauri::command]
pub fn install_webcli_extension(app: AppHandle) -> Result<WebcliInstallInfo, String> {
    let source = resolve_extension_source(&app)?;
    let destination = extension_install_dir(&app)?;
    if destination.exists() {
        fs::remove_dir_all(&destination).map_err(|err| err.to_string())?;
    }
    copy_dir_all(&source, &destination)?;
    let opened_chrome = open_chrome_extensions_impl();
    let revealed = reveal_path_impl(&destination);
    Ok(WebcliInstallInfo {
        extension_dir: destination.display().to_string(),
        source_dir: source.display().to_string(),
        installed: true,
        opened_chrome,
        revealed,
    })
}

/// 打开 Chrome 的扩展管理页。
#[tauri::command]
pub fn open_chrome_extensions() -> bool {
    open_chrome_extensions_impl()
}

/// 在系统文件管理器中定位已安装的扩展目录。
#[tauri::command]
pub fn reveal_webcli_extension_dir(app: AppHandle) -> Result<String, String> {
    let destination = extension_install_dir(&app)?;
    if !destination.exists() {
        return Err("尚未安装 WebCli_PRO 扩展".to_string());
    }
    reveal_path_impl(&destination);
    Ok(destination.display().to_string())
}
