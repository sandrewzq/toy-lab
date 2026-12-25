package cn.home.toylab

import android.os.Build
import android.os.Bundle
import android.print.PrintAttributes
import android.print.PrintManager
import android.view.InputDevice
import android.view.MotionEvent
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat

class MainActivity : TauriActivity() {
    private var printing: WebView? = null
    private val macPreview by lazy {
        BuildConfig.DEBUG && Build.HARDWARE == "ranchu" &&
            intent.getBooleanExtra("cn.home.toylab.MAC_TRACKPAD", false)
    }

    override fun dispatchGenericMotionEvent(event: MotionEvent): Boolean {
        if (event.action != MotionEvent.ACTION_SCROLL || !macPreview ||
            !event.isFromSource(InputDevice.SOURCE_MOUSE) || event.pointerCount != 1
        ) return super.dispatchGenericMotionEvent(event)

        // In the Mac preview, scrcpy sends one wheel tick per 10 trackpad points.
        // The emulator WebView scrolls 64 CSS pixels per tick. Keep touch events native.
        val coords = MotionEvent.PointerCoords()
        val pointer = MotionEvent.PointerProperties()
        event.getPointerCoords(0, coords)
        event.getPointerProperties(0, pointer)
        for (axis in intArrayOf(MotionEvent.AXIS_VSCROLL, MotionEvent.AXIS_HSCROLL)) {
            coords.setAxisValue(axis, coords.getAxisValue(axis) * (10f / 64f))
        }
        val adjusted = MotionEvent.obtain(
            event.downTime, event.eventTime, event.action, 1, arrayOf(pointer), arrayOf(coords),
            event.metaState, event.buttonState, event.xPrecision, event.yPrecision,
            event.deviceId, event.edgeFlags, event.source, event.flags
        )
        return try {
            super.dispatchGenericMotionEvent(adjusted)
        } finally {
            adjusted.recycle()
        }
    }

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
        // WebView can defer localStorage writes past a quick exit. Keep one private
        // progress snapshot, without exposing preferences keys or arbitrary paths.
        val progress = getSharedPreferences("progress", MODE_PRIVATE)
        webView.addJavascriptInterface(object {
            @JavascriptInterface
            fun read(): String? = progress.getString("device-v1", null)

            @JavascriptInterface
            fun save(snapshot: String): Boolean {
                if (snapshot.length > 1_048_576) return false
                // The JavaScript bridge runs off the UI thread. Acknowledge only
                // after the write so an immediate process stop keeps this step.
                return progress.edit().putString("device-v1", snapshot).commit()
            }
        }, "ToyProgress")

        // Printing has no parameters and only uses the bundled document.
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
