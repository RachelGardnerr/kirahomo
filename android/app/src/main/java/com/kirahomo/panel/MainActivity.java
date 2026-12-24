package com.kirahomo.panel;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.tts.TextToSpeech;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * KiraHomo Android 独立客户端壳层：
 * - 内置本地 HTTP 静态服务加载离线二次元面板（支持本地/局域网 Mihomo 控制端口与 WebSocket）
 * - 原生文件选择器支持上传自定义声音文件、背景壁纸、立绘头像与自定义字体
 * - 解锁媒体自动播放并注入 Android 原生 TextToSpeech 桥接 (window.KiraNativeTTS)
 * - 注入原生 APP 身份与应用内 APK 更新桥接 (window.KiraNativeApp)
 */
public class MainActivity extends Activity {
    private static final int FILE_CHOOSER_REQUEST_CODE = 10042;
    private static final int INSTALL_PERMISSION_REQUEST_CODE = 10043;

    private WebView webView;
    private LocalAssetServer assetServer;
    private ValueCallback<Uri[]> filePathCallback;
    private TextToSpeech textToSpeech;
    private volatile boolean ttsReady = false;
    private volatile boolean apkDownloading = false;
    private volatile File pendingApkFile = null;
    private long lastBackPressMs = 0L;

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#10142a"));
        root.setFitsSystemWindows(true);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars());
                v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
                return insets;
            });
        }

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#10142a"));
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        setContentView(root);

        initNativeTts();
        configureWebView(webView);

        assetServer = new LocalAssetServer(getAssets());
        try {
            int port = assetServer.start();
            webView.loadUrl("http://127.0.0.1:" + port + "/index.html");
        } catch (IOException e) {
            Toast.makeText(this, "启动本地面板服务失败: " + e.getMessage(), Toast.LENGTH_LONG).show();
            webView.loadUrl("file:///android_asset/www/index.html");
        }
    }

    private void initNativeTts() {
        try {
            textToSpeech = new TextToSpeech(getApplicationContext(), status -> {
                ttsReady = (status == TextToSpeech.SUCCESS);
            });
        } catch (Throwable ignored) {
            ttsReady = false;
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView(WebView wv) {
        WebSettings settings = wv.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        wv.addJavascriptInterface(new NativeTtsBridge(), "KiraNativeTTS");
        wv.addJavascriptInterface(new NativeAppBridge(), "KiraNativeApp");

        wv.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String host = uri.getHost();
                String scheme = uri.getScheme();
                if ("127.0.0.1".equals(host) || "localhost".equals(host)) {
                    return false;
                }
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    openExternally(uri);
                    return true;
                }
                return false;
            }
        });

        wv.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            if (url != null && !url.isEmpty()) {
                openExternally(Uri.parse(url));
            }
        });

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(
                    WebView webView,
                    ValueCallback<Uri[]> filePathCallback,
                    FileChooserParams fileChooserParams
            ) {
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);

                String mime = "*/*";
                if (fileChooserParams != null && fileChooserParams.getAcceptTypes() != null) {
                    String[] accepts = fileChooserParams.getAcceptTypes();
                    for (String a : accepts) {
                        if (a == null || a.trim().isEmpty()) continue;
                        if (a.startsWith("image/")) {
                            mime = "image/*";
                            break;
                        }
                        if (a.startsWith("audio/")) {
                            mime = "audio/*";
                            break;
                        }
                    }
                }
                intent.setType(mime);
                if (fileChooserParams != null
                        && fileChooserParams.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) {
                    intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                }

                try {
                    startActivityForResult(
                            Intent.createChooser(intent, "选择文件"),
                            FILE_CHOOSER_REQUEST_CODE
                    );
                    return true;
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    Toast.makeText(MainActivity.this, "无法打开文件选择器", Toast.LENGTH_SHORT).show();
                    return false;
                }
            }
        });
    }

    private void openExternally(Uri uri) {
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception ignored) {
            Toast.makeText(this, "未找到可打开链接的应用", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == INSTALL_PERMISSION_REQUEST_CODE) {
            File target = pendingApkFile;
            if (target != null && target.exists()) {
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                        || getPackageManager().canRequestPackageInstalls()) {
                    pendingApkFile = null;
                    launchApkInstaller(target);
                } else {
                    emitAppUpdateEvent("error", 0, 0, 0, "未授予「安装未知应用」权限，请授权后重试或使用浏览器下载安装");
                }
            }
            return;
        }
        if (requestCode != FILE_CHOOSER_REQUEST_CODE || filePathCallback == null) {
            return;
        }
        Uri[] results = null;
        if (resultCode == Activity.RESULT_OK && data != null) {
            List<Uri> uris = new ArrayList<>();
            Uri single = data.getData();
            if (single != null) {
                uris.add(single);
            } else {
                ClipData clipData = data.getClipData();
                if (clipData != null) {
                    for (int i = 0; i < clipData.getItemCount(); i++) {
                        Uri u = clipData.getItemAt(i).getUri();
                        if (u != null) uris.add(u);
                    }
                }
            }
            if (!uris.isEmpty()) {
                results = uris.toArray(new Uri[0]);
            }
        }
        filePathCallback.onReceiveValue(results);
        filePathCallback = null;
    }

    private void emitAppUpdateEvent(
            String state,
            int progress,
            long downloadedBytes,
            long totalBytes,
            String message
    ) {
        try {
            JSONObject obj = new JSONObject();
            obj.put("state", state);
            obj.put("progress", progress);
            obj.put("downloadedBytes", downloadedBytes);
            obj.put("totalBytes", totalBytes);
            obj.put("message", message != null ? message : "");
            final String js =
                    "window.__kiraAppUpdateCallback && window.__kiraAppUpdateCallback("
                            + obj.toString() + ");";
            runOnUiThread(() -> {
                if (webView != null) {
                    webView.evaluateJavascript(js, null);
                }
            });
        } catch (Throwable ignored) {
        }
    }

    private String sanitizeApkFileName(String rawName) {
        String name = rawName != null ? rawName.trim() : "";
        name = name.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (name.isEmpty()) {
            name = "KiraHomo-update.apk";
        }
        if (!name.toLowerCase(Locale.US).endsWith(".apk")) {
            name = name + ".apk";
        }
        return name;
    }

    private void triggerApkInstall(File apkFile, long fileSize) {
        runOnUiThread(() -> {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !getPackageManager().canRequestPackageInstalls()) {
                pendingApkFile = apkFile;
                emitAppUpdateEvent(
                        "permission",
                        100,
                        fileSize,
                        fileSize,
                        "请在系统设置中允许 KiraHomo 安装未知应用，授权返回后将自动继续安装"
                );
                Toast.makeText(
                        this,
                        "请开启「允许来自此来源的应用」权限以继续更新",
                        Toast.LENGTH_LONG
                ).show();
                try {
                    Intent permIntent = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + getPackageName())
                    );
                    startActivityForResult(permIntent, INSTALL_PERMISSION_REQUEST_CODE);
                } catch (Exception e) {
                    emitAppUpdateEvent("error", 0, 0, 0, "无法打开安装权限设置，请改用浏览器下载安装");
                }
                return;
            }
            launchApkInstaller(apkFile);
        });
    }

    private void launchApkInstaller(File apkFile) {
        try {
            long size = apkFile.length();
            emitAppUpdateEvent("installing", 100, size, size, "APK 下载完成，正在呼起系统安装器...");
            Uri contentUri = Uri.parse(
                    "content://" + ApkFileProvider.AUTHORITY + "/" + Uri.encode(apkFile.getName())
            );
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            emitAppUpdateEvent(
                    "error",
                    0,
                    0,
                    0,
                    "呼起系统安装器失败: " + (e.getMessage() != null ? e.getMessage() : "未知错误")
            );
        }
    }

    private void startApkDownload(final String rawUrl, final String suggestedFileName) {
        final String safeName = sanitizeApkFileName(suggestedFileName);
        new Thread(() -> {
            HttpURLConnection conn = null;
            File partFile = null;
            try {
                File updatesDir = new File(getCacheDir(), "updates");
                if (!updatesDir.exists()) {
                    updatesDir.mkdirs();
                }
                // 清理旧缓存安装包，释放空间
                File[] existing = updatesDir.listFiles();
                if (existing != null) {
                    for (File f : existing) {
                        if (f.isFile()) {
                            f.delete();
                        }
                    }
                }

                emitAppUpdateEvent("downloading", 0, 0, 0, "正在连接下载服务器...");

                String currentUrl = rawUrl;
                int redirects = 0;
                while (redirects < 8) {
                    URL urlObj = new URL(currentUrl);
                    conn = (HttpURLConnection) urlObj.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", "KiraHomo-Android/" + readAppVersionName());
                    conn.setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream, */*");

                    int code = conn.getResponseCode();
                    if (code == HttpURLConnection.HTTP_MOVED_PERM
                            || code == HttpURLConnection.HTTP_MOVED_TEMP
                            || code == HttpURLConnection.HTTP_SEE_OTHER
                            || code == 307
                            || code == 308) {
                        String location = conn.getHeaderField("Location");
                        conn.disconnect();
                        if (location == null || location.trim().isEmpty()) {
                            throw new IOException("重定向响应缺少目标地址");
                        }
                        currentUrl = new URL(urlObj, location).toString();
                        redirects++;
                        continue;
                    }
                    if (code != HttpURLConnection.HTTP_OK) {
                        throw new IOException("下载服务器返回 HTTP " + code);
                    }
                    break;
                }
                if (conn == null || redirects >= 8) {
                    throw new IOException("下载重定向次数过多");
                }

                long totalBytes = conn.getContentLengthLong();
                partFile = new File(updatesDir, safeName + ".part");
                File finalFile = new File(updatesDir, safeName);

                long downloaded = 0L;
                long lastReportMs = 0L;
                byte[] headerBytes = new byte[2];
                int headerRead = 0;

                try (InputStream in = conn.getInputStream();
                     FileOutputStream out = new FileOutputStream(partFile)) {
                    byte[] buffer = new byte[16384];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (headerRead < 2) {
                            int need = Math.min(2 - headerRead, read);
                            System.arraycopy(buffer, 0, headerBytes, headerRead, need);
                            headerRead += need;
                        }
                        out.write(buffer, 0, read);
                        downloaded += read;

                        long now = System.currentTimeMillis();
                        if (now - lastReportMs >= 180) {
                            lastReportMs = now;
                            int pct = totalBytes > 0
                                    ? (int) Math.min(99, (downloaded * 100L) / totalBytes)
                                    : 0;
                            emitAppUpdateEvent("downloading", pct, downloaded, totalBytes, "正在下载安装包...");
                        }
                    }
                    out.flush();
                }

                // 校验 APK/ZIP 魔数 ("PK")，避免镜像站返回 HTML 错误页导致安装异常
                if (downloaded < 10240 || headerRead < 2 || headerBytes[0] != 0x50 || headerBytes[1] != 0x4B) {
                    if (partFile.exists()) partFile.delete();
                    throw new IOException("下载的文件不是有效的 APK 安装包，请检查网络或镜像源设置");
                }

                if (finalFile.exists()) {
                    finalFile.delete();
                }
                if (!partFile.renameTo(finalFile)) {
                    throw new IOException("无法保存已下载的安装包文件");
                }

                emitAppUpdateEvent("downloading", 100, downloaded, Math.max(totalBytes, downloaded), "下载完成，准备安装...");
                triggerApkInstall(finalFile, downloaded);
            } catch (Throwable t) {
                if (partFile != null && partFile.exists()) {
                    partFile.delete();
                }
                String msg = t.getMessage() != null && !t.getMessage().isEmpty()
                        ? t.getMessage()
                        : "APK 下载失败，请稍后重试或改用浏览器下载";
                emitAppUpdateEvent("error", 0, 0, 0, msg);
            } finally {
                if (conn != null) {
                    try {
                        conn.disconnect();
                    } catch (Throwable ignored) {
                    }
                }
                apkDownloading = false;
            }
        }, "KiraApkUpdater").start();
    }

    private String readAppVersionName() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (info != null && info.versionName != null && !info.versionName.trim().isEmpty()) {
                return info.versionName.trim();
            }
        } catch (PackageManager.NameNotFoundException ignored) {
        }
        return "1.5.1";
    }

    @SuppressWarnings("deprecation")
    private long readAppVersionCode() {
        try {
            PackageInfo info = getPackageManager().getPackageInfo(getPackageName(), 0);
            if (info != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    return info.getLongVersionCode();
                }
                return info.versionCode;
            }
        } catch (PackageManager.NameNotFoundException ignored) {
        }
        return 10501L;
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackPressMs < 1800) {
            super.onBackPressed();
        } else {
            lastBackPressMs = now;
            Toast.makeText(this, "再按一次返回退出 KiraHomo", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onDestroy() {
        if (textToSpeech != null) {
            try {
                textToSpeech.stop();
                textToSpeech.shutdown();
            } catch (Throwable ignored) {
            }
            textToSpeech = null;
        }
        if (assetServer != null) {
            assetServer.stop();
            assetServer = null;
        }
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private final class NativeAppBridge {
        @JavascriptInterface
        public boolean isAndroidApp() {
            return true;
        }

        @JavascriptInterface
        public String getAppVersionName() {
            return readAppVersionName();
        }

        @JavascriptInterface
        public long getAppVersionCode() {
            return readAppVersionCode();
        }

        @JavascriptInterface
        public String getPackageName() {
            return MainActivity.this.getPackageName();
        }

        @JavascriptInterface
        public boolean isDownloading() {
            return apkDownloading;
        }

        @JavascriptInterface
        public boolean downloadAndInstallApk(String url, String fileName) {
            if (url == null || (!url.startsWith("https://") && !url.startsWith("http://"))) {
                return false;
            }
            if (apkDownloading) {
                return false;
            }
            apkDownloading = true;
            startApkDownload(url.trim(), fileName);
            return true;
        }

        @JavascriptInterface
        public boolean openUrl(String url) {
            if (url == null || url.trim().isEmpty()) return false;
            runOnUiThread(() -> openExternally(Uri.parse(url.trim())));
            return true;
        }
    }

    private final class NativeTtsBridge {
        @JavascriptInterface
        public boolean isAvailable() {
            return ttsReady && textToSpeech != null;
        }

        @JavascriptInterface
        public boolean speak(String text, String langTag, float pitch, float rate) {
            if (!ttsReady || textToSpeech == null || text == null || text.trim().isEmpty()) {
                return false;
            }
            try {
                Locale targetLocale = "ja-JP".equalsIgnoreCase(langTag)
                        ? Locale.JAPAN
                        : Locale.SIMPLIFIED_CHINESE;
                int avail = textToSpeech.isLanguageAvailable(targetLocale);
                if (avail < TextToSpeech.LANG_AVAILABLE) {
                    return false;
                }
                textToSpeech.setLanguage(targetLocale);
                textToSpeech.setPitch(Math.max(0.5f, Math.min(2.0f, pitch)));
                textToSpeech.setSpeechRate(Math.max(0.6f, Math.min(1.6f, rate)));
                int res = textToSpeech.speak(
                        text,
                        TextToSpeech.QUEUE_FLUSH,
                        null,
                        "kira-" + System.currentTimeMillis()
                );
                return res == TextToSpeech.SUCCESS;
            } catch (Throwable ignored) {
                return false;
            }
        }

        @JavascriptInterface
        public void stop() {
            if (textToSpeech != null) {
                try {
                    textToSpeech.stop();
                } catch (Throwable ignored) {
                }
            }
        }
    }
}
