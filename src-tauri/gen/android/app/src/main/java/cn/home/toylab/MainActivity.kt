package cn.home.toylab

import android.os.Bundle
import android.webkit.WebView
import android.webkit.JavascriptInterface
import android.print.PrintManager
import android.print.PrintAttributes
import android.view.WindowManager
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
    private var printing: WebView? = null

    override fun onResume() {
        super.onResume()
        printing?.evaluateJavascript("window.dispatchEvent(new Event('afterprint'))", null)
        printing = null
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            with(WindowCompat.getInsetsController(window, window.decorView)) {
                systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                hide(WindowInsetsCompat.Type.systemBars())
            }
        }
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        webView.settings.apply {
            allowFileAccess = false
            allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false
            setGeolocationEnabled(false)
        }
        // This bridge has no parameters and no file, URL or shell access.
        // The app only displays the bundled, navigation-restricted main document.
        webView.addJavascriptInterface(object {
            @JavascriptInterface
            fun print() {
                webView.post {
                    if (printing != null || webView.url?.startsWith("http://tauri.localhost/") != true) return@post
                    val title = "玩具实验室"
                    val manager = getSystemService(PRINT_SERVICE) as? PrintManager
                    val attrs = PrintAttributes.Builder()
                        .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
                        .setMinMargins(PrintAttributes.Margins.NO_MARGINS)
                        .build()
                    val job = runCatching {
                        manager?.print(title, webView.createPrintDocumentAdapter(title), attrs)
                    }.getOrNull()
                    if (job != null) printing = webView
                    else webView.evaluateJavascript("window.dispatchEvent(new Event('printerror'))", null)
                }
            }
        }, "ToyPrint")
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                webView.evaluateJavascript("window.toyBack?.() === true") { handled ->
                    if (handled != "true") moveTaskToBack(true)
                }
            }
        })
    }

    override fun onWebViewHistoryChanged(webView: WebView) {
        super.onWebViewHistoryChanged(webView)
        webView.evaluateJavascript("location.hash.startsWith('#/guide/')") { active ->
            val flag = WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            val keepAwake = active == "true"
            val wasAwake = (window.attributes.flags and flag) != 0
            if (keepAwake == wasAwake) return@evaluateJavascript
            if (keepAwake) window.addFlags(flag) else window.clearFlags(flag)
        }
    }
}
