use tauri::WebviewWindowBuilder;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            // The offline app only navigates within its bundled main document.
            // Hash changes switch between the gallery, a work and its steps.
            let config = &app.config().app.windows[0];
            WebviewWindowBuilder::from_config(app, config)?
                .on_navigation(|url| {
                    matches!(url.scheme(), "http" | "https")
                        && url.host_str() == Some("tauri.localhost")
                        && url.port().is_none()
                        && matches!(url.path(), "/" | "/index.html")
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("无法启动玩具实验室");
}
