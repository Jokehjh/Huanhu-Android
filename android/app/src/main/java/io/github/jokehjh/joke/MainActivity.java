package io.github.jokehjh.joke;

import android.content.ComponentCallbacks2;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.os.SystemClock;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebView;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;
import com.getcapacitor.WebViewListener;

import java.io.File;

public class MainActivity extends BridgeActivity {
    private long lastWebViewRecoveryAt = 0L;
    /** 焦点回调里重套布局的最小间隔，防止 inset 反复改写把页面抖起来。 */
    private static final long ADAPTIVE_REAPPLY_GUARD_MS = 500L;
    private long lastAdaptiveApplyAt = 0L;
    /**
     * How many renderer rebuilds we run back to back before giving up.
     *
     * The old policy was "recreate once, then finish()": a second renderer death inside 15 seconds
     * closed the activity, and that is exactly what a user reports as 闪退 (the app vanishes).
     * A renderer death is the system reclaiming a sandboxed process — surfacing it in the same
     * activity is the normal, recoverable path for Chromium on Android, so rebuild a few times
     * before treating the page as unloadable. The crash trail records every death either way.
     */
    private static final int MAX_BACK_TO_BACK_RENDERER_RECOVERIES = 3;
    private static final long RENDERER_RECOVERY_WINDOW_MS = 60_000L;
    private static final String WEBVIEW_UPDATE_PREFS = "folia_webview_update";
    private static final String WEBVIEW_UPDATE_KEY = "last_cleared_update_time";
    private int rendererRecoveries = 0;
    private long lastUserLeaveRecordAt = 0L;
    private long lastTrimMemoryRecordAt = 0L;
    private int lastTrimMemoryLevel = Integer.MIN_VALUE;
    /** YouTube Music 的登录屏是一个独立 Activity：结果从这条通道交回插件。 */
    private ActivityResultLauncher<Intent> ytmSignInLauncher;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        CrashDiagnostics.install(getApplicationContext());
        clearWebViewCachesAfterAppUpdate();
        registerPlugin(FoliaNativePlugin.class);
        registerPlugin(FoliaAnalysisModelsPlugin.class);
        registerPlugin(FoliaModsPlugin.class);
        registerPlugin(FoliaNativeStagePlugin.class);
        registerPlugin(JokeUpdaterPlugin.class);
        registerPlugin(io.github.jokehjh.joke.coloros.FoliaColorOsLyricsPlugin.class);
        super.onCreate(savedInstanceState);
        CrashDiagnostics.recordText(
            getApplicationContext(),
            "activity-lifecycle",
            "main",
            "create",
            "restoredState=" + (savedInstanceState != null),
            "onCreate"
        );
        installWebViewRendererGuard();
        applyFullscreenWindow();
        WebView webView = getBridge().getWebView();
        WebSettings settings = webView.getSettings();
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        // 关闭 WebView 自带的双指缩放与缩放控件：首页/列表不应被捏放。
        // 专辑墙等页面的捏合缩放由 JS 手势自行处理，不受此开关影响。
        settings.setSupportZoom(false);
        // 安卓 WebView 默认允许「拉伸回弹」：手指往下拖整页会跟着被拉出去再弹回来，
        // 页面在边缘一抽一抽地动，看起来像在抖。界面自己的滚动交给网页处理，
        // 这里把系统那层回弹关掉。
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setBackgroundColor(0xFF04121B);
        // 窗口这一层也跟着刷成湖底深色：WebView 和窗口之间只要有一两个像素没画满，
        // 露出来的就是系统默认的浅色，屏幕上就是那圈「白边」。
        getWindow().setBackgroundDrawable(new ColorDrawable(0xFF04121B));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            // 全屏时系统会在系统栏后面自动加一层浅色保护色，那层也会从边缘透出来。
            getWindow().setStatusBarContrastEnforced(false);
            getWindow().setNavigationBarContrastEnforced(false);
        }
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                // Let the WebView close its own settings/effects layer first. When nothing is open the
                // JS handler now moves the task to the background so playback keeps running; this
                // finish() only remains as the fallback for a WebView with no backButton listener.
                if (FoliaNativePlugin.emitBackPressed()) return;
                CrashDiagnostics.recordText(
                    getApplicationContext(),
                    "activity-lifecycle",
                    "main",
                    "back-finish",
                    "Back had no open layer; finishing activity",
                    "OnBackPressedCallback"
                );
                finish();
            }
        });
        PhoneLayoutOrientation.apply(this);
        PhoneFitCutout.apply(this);
        restoreAdaptiveLayout(webView);
        // 启动时窗口焦点和系统栏状态还会变一次，只应用一遍会被后面的 inset 恢复覆盖。
        // 但这里原来排了 500 / 1500 两组共四次重套，每一次都会重设系统栏显隐、
        // 顺带把 WebView 的 inset 改一遍，页面就在进软件的头两秒连着抽。
        // 收敛成一次：等焦点和系统栏都稳定下来之后补一次就够。
        webView.postDelayed(() -> restoreAdaptiveLayout(webView), 600);
    }

    @Override
    public void onPause() {
        DisplayFrameRateJournal.stop();
        super.onPause();
    }

    /**
     * The PWA service worker caches index.html and every hashed asset. After an APK update the
     * cached index.html can reference chunks that no longer exist in the new package, and that
     * first launch has to run the old JS before the new bundle can repair anything. Clear only
     * WebView's HTTP / service-worker / code caches once per install so the first launch reads the
     * fresh index.html from the APK. Cookies, localStorage and IndexedDB are deliberately kept.
     */
    private void clearWebViewCachesAfterAppUpdate() {
        long updateTime;
        try {
            updateTime = getPackageManager().getPackageInfo(getPackageName(), 0).lastUpdateTime;
        } catch (Exception error) {
            CrashDiagnostics.recordText(
                getApplicationContext(),
                "webview-cache-cleanup",
                "main",
                "package-info-error",
                error.getClass().getSimpleName() + ": " + error.getMessage(),
                "Could not read lastUpdateTime"
            );
            return;
        }

        SharedPreferences preferences = getSharedPreferences(WEBVIEW_UPDATE_PREFS, MODE_PRIVATE);
        if (preferences.getLong(WEBVIEW_UPDATE_KEY, -1L) == updateTime) return;
        preferences.edit().putLong(WEBVIEW_UPDATE_KEY, updateTime).apply();

        File webViewRoot = new File(getDataDir(), "app_webview/Default");
        String[] cachePaths = {
            "HTTP Cache",
            "Code Cache",
            "GPUCache",
            "DawnGraphiteCache",
            "DawnWebGPUCache",
            "Service Worker",
            "Cache",
        };
        for (String path : cachePaths) deleteQuietly(new File(webViewRoot, path));
    }

    private static void deleteQuietly(File file) {
        if (file == null || !file.exists()) return;
        File[] children = file.listFiles();
        if (children != null) {
            for (File child : children) deleteQuietly(child);
        }
        // Failure is non-fatal: the JS-side recovery still handles a stale chunk reference.
        //noinspection ResultOfMethodCallIgnored
        file.delete();
    }

    /**
     * A dead WebView renderer kills the Android process when the client returns false, so we take
     * the callback, record why it ended, and rebuild the activity. Repeated deaths still end the
     * app, but only after several rebuilds inside a minute: closing on the second one turned a
     * recoverable renderer kill into the app disappearing mid-use.
     */
    /**
     * 给 YouTube Music 登录屏注册一个 Activity Result 通道：登录结果（cookie 与 UA）从
     * YtmSignInActivity 交回 FoliaYtm 插件，插件再把 Bridge 的调用收尾。
     */
    private void attachYtmSignInLauncher() {
        ytmSignInLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> {
                PluginHandle handle = getBridge().getPlugin("FoliaYtm");
                if (handle != null && handle.getInstance() instanceof FoliaYtmPlugin) {
                    ((FoliaYtmPlugin) handle.getInstance())
                        .onSignInActivityResult(result.getResultCode(), result.getData());
                }
            }
        );
        PluginHandle ytm = getBridge().getPlugin("FoliaYtm");
        if (ytm != null && ytm.getInstance() instanceof FoliaYtmPlugin) {
            ((FoliaYtmPlugin) ytm.getInstance()).attachSignInLauncher(ytmSignInLauncher);
        }
    }

    private void installWebViewRendererGuard() {
        getBridge().addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                boolean didCrash = detail != null && detail.didCrash();
                int priority = detail == null ? -1 : detail.rendererPriorityAtExit();
                CrashDiagnostics.recordText(
                    getApplicationContext(),
                    "webview-renderer-gone",
                    "renderer",
                    didCrash ? "renderer-crash" : "renderer-killed",
                    "didCrash=" + didCrash + " priorityAtExit=" + priority,
                    "Capacitor WebView renderer process ended"
                );

                long now = SystemClock.elapsedRealtime();
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    // A quiet minute means the previous rebuild held: start counting again.
                    if (now - lastWebViewRecoveryAt > RENDERER_RECOVERY_WINDOW_MS) rendererRecoveries = 0;
                    lastWebViewRecoveryAt = now;
                    rendererRecoveries += 1;
                    if (rendererRecoveries > MAX_BACK_TO_BACK_RENDERER_RECOVERIES) {
                        // Still dying after several rebuilds: better to stop than to loop forever.
                        // The crash trail above already says what the renderer reported.
                        CrashDiagnostics.recordText(
                            getApplicationContext(),
                            "webview-renderer-gone",
                            "renderer",
                            "renderer-give-up",
                            "rendererRecoveries=" + rendererRecoveries
                                + " windowMs=" + RENDERER_RECOVERY_WINDOW_MS,
                            "finish after repeated renderer deaths"
                        );
                        finish();
                        return;
                    }
                    if (view != null) view.destroy();
                    CrashDiagnostics.recordText(
                        getApplicationContext(),
                        "webview-renderer-guard",
                        "main",
                        "recreate",
                        "attempt=" + rendererRecoveries + " didCrash=" + didCrash,
                        "rebuilding activity after renderer death"
                    );
                    recreate();
                });
                return true;
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        // 前台时每秒记一次系统刷新率，供「复制诊断数据」导出回落过程。
        DisplayFrameRateJournal.start(this);
        if (getBridge() != null) {
            WebView webView = getBridge().getWebView();
            if (webView != null) {
                webView.postDelayed(() -> restoreAdaptiveLayout(webView), 100);
            }
        }
        PhoneFitCutout.apply(this);
    }

    @Override
    protected void onUserLeaveHint() {
        long now = SystemClock.elapsedRealtime();
        if (now - lastUserLeaveRecordAt < 3000L) {
            super.onUserLeaveHint();
            return;
        }
        lastUserLeaveRecordAt = now;
        CrashDiagnostics.recordText(
            getApplicationContext(),
            "activity-lifecycle",
            "main",
            "user-leave",
            "User left the app (Home, Recents, or app switch)",
            "onUserLeaveHint"
        );
        super.onUserLeaveHint();
    }

    @Override
    public void onStop() {
        CrashDiagnostics.recordText(
            getApplicationContext(),
            "activity-lifecycle",
            "main",
            "stop",
            "isFinishing=" + isFinishing() + " changingConfigurations=" + isChangingConfigurations(),
            "onStop"
        );
        super.onStop();
    }

    @Override
    public void onDestroy() {
        CrashDiagnostics.recordText(
            getApplicationContext(),
            "activity-lifecycle",
            "main",
            "destroy",
            "isFinishing=" + isFinishing() + " changingConfigurations=" + isChangingConfigurations(),
            "onDestroy"
        );
        super.onDestroy();
    }

    @Override
    public void onTrimMemory(int level) {
        long now = SystemClock.elapsedRealtime();
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW
            && (level != lastTrimMemoryLevel || now - lastTrimMemoryRecordAt >= 10000L)) {
            lastTrimMemoryLevel = level;
            lastTrimMemoryRecordAt = now;
            CrashDiagnostics.recordText(
                getApplicationContext(),
                "memory-pressure",
                "main",
                "trim-memory",
                "level=" + level,
                "onTrimMemory"
            );
        }
        super.onTrimMemory(level);
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        // 焦点变化会连着来好几次（系统栏显隐、输入法、手势条都会触发）。每次都在这里
        // 重新套一遍沉浸式布局，会把 WebView 的 inset 反复改掉，页面跟着一抽一抽。
        // 同一个状态在 500ms 内只应用一次。
        if (!hasFocus || getBridge() == null) return;
        long now = SystemClock.uptimeMillis();
        if (now - lastAdaptiveApplyAt < ADAPTIVE_REAPPLY_GUARD_MS) return;
        lastAdaptiveApplyAt = now;
        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.post(() -> restoreAdaptiveLayout(webView));
            webView.post(() -> PhoneFitCutout.apply(this));
        }
    }

    /**
     * 把窗口按「真全屏」来要：老式的 FLAG_FULLSCREEN + 四个 layout/hide 位，加上铺满挖孔区。
     *
     * 新版 edge-to-edge 接口（setDecorFitsSystemWindows）只是「内容不避让系统栏」，
     * 窗口本身仍然算普通窗口；厂商 ROM 对这种窗口有可能按「卡片」来画（会留一圈描边、
     * 四角切圆角）。FLAG_FULLSCREEN 是老接口，但它表达的是「这个窗口就要占满整块屏幕」，
     * 厂商实现普遍认这一条，所以两套一起用，能把窗口真正顶到屏幕四边。
     */
    private void applyFullscreenWindow() {
        try {
            Window window = getWindow();
            window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                WindowManager.LayoutParams params = window.getAttributes();
                // ALWAYS：连挖孔/刘海那块也归窗口，不再给系统留出安全区。
                params.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS;
                window.setAttributes(params);
            }
            View decor = window.getDecorView();
            decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
            );
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                window.setStatusBarContrastEnforced(false);
                window.setNavigationBarContrastEnforced(false);
            }
        } catch (Throwable error) {
            android.util.Log.w("FoliaMainActivity", "apply fullscreen window failed", error);
        }
    }

    // 用户在设置里开过「自适应屏幕分辨率」的话，恢复沉浸式全屏。失败时回滚，避免反复启动就崩。
    private void restoreAdaptiveLayout(WebView webView) {
        // 自适应布局的 inset 操作可能重置 cutout 模式，这里统一补一次挖孔适配。
        PhoneFitCutout.apply(this);
        if (!AdaptiveLayout.isEnabled(this)) return;
        if (!AdaptiveLayout.apply(this, webView, true)) {
            AdaptiveLayout.setEnabled(this, false);
        }
    }
}
