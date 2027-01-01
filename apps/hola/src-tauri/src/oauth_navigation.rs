// @name oauth_navigation.rs
// @description 桌面端 OAuth 回调导航拦截：把外部 Hola 回调页转回应用自身 origin 完成票据兑换。
// @author dbxiao@foxmail.com
// @design dbxiao@foxmail.com
// @writen llm with agents
// @copyright (c) colajs.com All rights reserved.

use std::sync::{Arc, Mutex};

use tauri::plugin::{Builder, TauriPlugin};
use tauri::{Runtime, Url, Webview};

/// 判断 URL 是否是 OAuth 回调落地地址（含非空 ticket 的一次性票据）。
fn is_oauth_callback(url: &Url) -> bool {
    if url.path() != "/auth/callback" {
        return false;
    }
    let has_ticket = |raw: &str| {
        raw.split('&').any(|pair| {
            let (key, value) = pair.split_once('=').unwrap_or((pair, ""));
            key == "ticket" && !value.is_empty()
        })
    };
    url.query().is_some_and(has_ticket) || url.fragment().is_some_and(has_ticket)
}

/// 判断 URL 是否可能属于应用自身页面；用于忽略 about:blank 等初始导航。
fn is_app_candidate(url: &Url) -> bool {
    match url.scheme() {
        "tauri" => true,
        "http" | "https" => matches!(
            url.host_str(),
            Some("localhost") | Some("127.0.0.1") | Some("tauri.localhost")
        ),
        _ => false,
    }
}

/// 把外部 OAuth 回调 URL 重写到应用根路径，同时保留 query/fragment 中的票据。
///
/// 桌面端 WebView 直接跳转到云端授权入口；云端回调会落到 Hola Web 公网地址。
/// 公网页面无法写入桌面 WebView 的本地登录态，因此必须在导航前拦截，将票据带回
/// 应用自身 origin 的根路径，由 Hola 前端 `parseOAuthTicket` 完成兑换。
pub fn rewrite_oauth_callback(app_origin: &Url, url: &Url) -> Option<Url> {
    if !is_oauth_callback(url) {
        return None;
    }
    let same_origin =
        url.scheme() == app_origin.scheme()
            && url.host_str() == app_origin.host_str()
            && url.port_or_known_default() == app_origin.port_or_known_default();
    if same_origin {
        return None;
    }
    let mut target = app_origin.clone();
    target.set_path("/");
    target.set_query(url.query());
    target.set_fragment(url.fragment());
    Some(target)
}

/// 桌面端 OAuth 导航插件：记录首次加载的应用 origin，并在回调时拦截重写。
pub fn plugin<R: Runtime>() -> TauriPlugin<R> {
    let app_origin: Arc<Mutex<Option<Url>>> = Arc::new(Mutex::new(None));
    Builder::new("hola-oauth-navigation")
        .on_navigation(move |webview: &Webview<R>, url: &Url| {
            let mut guard = app_origin
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            if guard.is_none() {
                if is_app_candidate(url) {
                    *guard = Some(url.clone());
                }
                return true;
            }
            let origin = guard.clone();
            drop(guard);
            if let Some(origin) = origin {
                if let Some(target) = rewrite_oauth_callback(&origin, url) {
                    let _ = webview.navigate(target);
                    return false;
                }
            }
            true
        })
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn parse(raw: &str) -> Url {
        Url::parse(raw).expect("valid fixture URL")
    }

    #[test]
    fn rewrites_external_hola_callback_to_app_root_with_ticket() {
        let app = parse("tauri://localhost/");
        let landing = parse(
            "https://hola.colamuse.com/auth/callback#ticket=abc123&provider=google&mode=login&redirect=%2F",
        );
        let target = rewrite_oauth_callback(&app, &landing).expect("should intercept");
        assert_eq!(target.scheme(), "tauri");
        assert_eq!(target.host_str(), Some("localhost"));
        assert_eq!(target.path(), "/");
        assert_eq!(
            target.fragment(),
            Some("ticket=abc123&provider=google&mode=login&redirect=%2F")
        );
    }

    #[test]
    fn rewrites_query_ticket_and_windows_origin() {
        let app = parse("http://tauri.localhost/");
        let landing = parse("https://hola.colamuse.com/auth/callback?ticket=query-ticket");
        let target = rewrite_oauth_callback(&app, &landing).expect("should intercept");
        assert_eq!(target.as_str(), "http://tauri.localhost/?ticket=query-ticket");
    }

    #[test]
    fn ignores_same_origin_dev_callback_and_unrelated_navigation() {
        let dev = parse("http://127.0.0.1:5175/");
        let same = parse("http://127.0.0.1:5175/auth/callback#ticket=dev-ticket");
        assert!(rewrite_oauth_callback(&dev, &same).is_none());
        let accounts = parse("https://accounts.google.com/o/oauth2/v2/auth?state=x");
        assert!(rewrite_oauth_callback(&dev, &accounts).is_none());
        let missing_ticket = parse("https://hola.colamuse.com/auth/callback#provider=google");
        assert!(rewrite_oauth_callback(&dev, &missing_ticket).is_none());
    }
}
