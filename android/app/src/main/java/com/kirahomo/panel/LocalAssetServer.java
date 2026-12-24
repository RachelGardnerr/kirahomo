package com.kirahomo.panel;

import android.content.res.AssetManager;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * 轻量级本地 127.0.0.1 静态资源 HTTP 服务器：
 * - 让 WebView 以 http://127.0.0.1:<port> 安全上下文加载面板（支持 IndexedDB / localStorage / Clipboard）
 * - 允许无 Mixed-Content 阻碍地访问本地/局域网 Mihomo HTTP 与 WebSocket 接口
 * - 支持 HTTP Range (206 Partial Content)，确保内置与自定义 MP3/WAV 音频流畅播放
 */
public final class LocalAssetServer {
    private static final int PREFERRED_PORT = 19098;
    private static final int MAX_PORT_TRIES = 20;

    private final AssetManager assetManager;
    private ServerSocket serverSocket;
    private ExecutorService executor;
    private volatile boolean running;
    private int port;

    public LocalAssetServer(AssetManager assetManager) {
        this.assetManager = assetManager;
    }

    public int start() throws IOException {
        IOException lastErr = null;
        InetAddress loopback = InetAddress.getByName("127.0.0.1");
        for (int i = 0; i < MAX_PORT_TRIES; i++) {
            int candidate = PREFERRED_PORT + i;
            try {
                serverSocket = new ServerSocket(candidate, 32, loopback);
                port = candidate;
                break;
            } catch (IOException e) {
                lastErr = e;
            }
        }
        if (serverSocket == null) {
            try {
                serverSocket = new ServerSocket(0, 32, loopback);
                port = serverSocket.getLocalPort();
            } catch (IOException e) {
                throw lastErr != null ? lastErr : e;
            }
        }

        running = true;
        executor = Executors.newCachedThreadPool();
        Thread acceptThread = new Thread(this::acceptLoop, "KiraAssetServer");
        acceptThread.setDaemon(true);
        acceptThread.start();
        return port;
    }

    public int getPort() {
        return port;
    }

    public void stop() {
        running = false;
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
            }
            serverSocket = null;
        }
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
    }

    private void acceptLoop() {
        while (running && serverSocket != null && !serverSocket.isClosed()) {
            try {
                Socket client = serverSocket.accept();
                if (executor != null && !executor.isShutdown()) {
                    executor.execute(() -> handleClient(client));
                } else {
                    client.close();
                }
            } catch (IOException ignored) {
                if (!running) break;
            }
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(8000);
            BufferedReader reader = new BufferedReader(
                    new InputStreamReader(new BufferedInputStream(s.getInputStream()), StandardCharsets.ISO_8859_1)
            );
            OutputStream out = new BufferedOutputStream(s.getOutputStream());

            String requestLine = reader.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;

            String[] parts = requestLine.split(" ");
            if (parts.length < 2) {
                sendError(out, 400, "Bad Request");
                return;
            }

            String method = parts[0].toUpperCase(Locale.ROOT);
            String rawTarget = parts[1];
            String rangeHeader = null;

            String headerLine;
            while ((headerLine = reader.readLine()) != null && !headerLine.isEmpty()) {
                int idx = headerLine.indexOf(':');
                if (idx > 0) {
                    String name = headerLine.substring(0, idx).trim();
                    if ("Range".equalsIgnoreCase(name)) {
                        rangeHeader = headerLine.substring(idx + 1).trim();
                    }
                }
            }

            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                sendError(out, 405, "Method Not Allowed");
                return;
            }

            int qIdx = rawTarget.indexOf('?');
            String rawPath = qIdx >= 0 ? rawTarget.substring(0, qIdx) : rawTarget;
            String decodedPath = URLDecoder.decode(rawPath, "UTF-8");
            if (decodedPath.isEmpty() || "/".equals(decodedPath)) {
                decodedPath = "/index.html";
            }

            // 严格防路径穿越
            String cleanRel = decodedPath.startsWith("/") ? decodedPath.substring(1) : decodedPath;
            if (cleanRel.contains("..") || cleanRel.contains("\\")) {
                sendError(out, 403, "Forbidden");
                return;
            }

            byte[] data = readAssetBytes("www/" + cleanRel);
            if (data == null && !cleanRel.contains(".")) {
                cleanRel = "index.html";
                data = readAssetBytes("www/index.html");
            }
            if (data == null) {
                sendError(out, 404, "Not Found");
                return;
            }

            String mime = guessMimeType(cleanRel);
            int totalLen = data.length;

            if (rangeHeader != null && rangeHeader.startsWith("bytes=")) {
                long start = 0;
                long end = totalLen - 1;
                String spec = rangeHeader.substring("bytes=".length()).split(",")[0].trim();
                int dash = spec.indexOf('-');
                try {
                    if (dash == 0) {
                        long suffix = Long.parseLong(spec.substring(1));
                        start = Math.max(0, totalLen - suffix);
                    } else if (dash > 0) {
                        start = Long.parseLong(spec.substring(0, dash));
                        if (dash < spec.length() - 1) {
                            end = Math.min(totalLen - 1, Long.parseLong(spec.substring(dash + 1)));
                        }
                    }
                } catch (NumberFormatException ignored) {
                    start = 0;
                    end = totalLen - 1;
                }

                if (start > end || start >= totalLen) {
                    String hdr = "HTTP/1.1 416 Range Not Satisfiable\r\n" +
                            "Content-Range: bytes */" + totalLen + "\r\n" +
                            "Connection: close\r\n\r\n";
                    out.write(hdr.getBytes(StandardCharsets.ISO_8859_1));
                    out.flush();
                    return;
                }

                int chunkLen = (int) (end - start + 1);
                String hdr = "HTTP/1.1 206 Partial Content\r\n" +
                        "Content-Type: " + mime + "\r\n" +
                        "Accept-Ranges: bytes\r\n" +
                        "Content-Range: bytes " + start + "-" + end + "/" + totalLen + "\r\n" +
                        "Content-Length: " + chunkLen + "\r\n" +
                        "Cache-Control: no-cache\r\n" +
                        "Connection: close\r\n\r\n";
                out.write(hdr.getBytes(StandardCharsets.ISO_8859_1));
                if (!"HEAD".equals(method)) {
                    out.write(data, (int) start, chunkLen);
                }
                out.flush();
                return;
            }

            String hdr = "HTTP/1.1 200 OK\r\n" +
                    "Content-Type: " + mime + "\r\n" +
                    "Accept-Ranges: bytes\r\n" +
                    "Content-Length: " + totalLen + "\r\n" +
                    "Cache-Control: no-cache\r\n" +
                    "Connection: close\r\n\r\n";
            out.write(hdr.getBytes(StandardCharsets.ISO_8859_1));
            if (!"HEAD".equals(method)) {
                out.write(data);
            }
            out.flush();
        } catch (IOException ignored) {
        }
    }

    private byte[] readAssetBytes(String assetPath) {
        try (InputStream in = assetManager.open(assetPath)) {
            ByteArrayOutputStream baos = new ByteArrayOutputStream(Math.max(4096, in.available()));
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) != -1) {
                baos.write(buf, 0, n);
            }
            return baos.toByteArray();
        } catch (IOException e) {
            return null;
        }
    }

    private void sendError(OutputStream out, int code, String message) throws IOException {
        byte[] body = (code + " " + message).getBytes(StandardCharsets.UTF_8);
        String hdr = "HTTP/1.1 " + code + " " + message + "\r\n" +
                "Content-Type: text/plain; charset=utf-8\r\n" +
                "Content-Length: " + body.length + "\r\n" +
                "Connection: close\r\n\r\n";
        out.write(hdr.getBytes(StandardCharsets.ISO_8859_1));
        out.write(body);
        out.flush();
    }

    private String guessMimeType(String path) {
        String lower = path.toLowerCase(Locale.ROOT);
        if (lower.endsWith(".html") || lower.endsWith(".htm")) return "text/html; charset=utf-8";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (lower.endsWith(".css")) return "text/css; charset=utf-8";
        if (lower.endsWith(".json")) return "application/json; charset=utf-8";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".gif")) return "image/gif";
        if (lower.endsWith(".ico")) return "image/x-icon";
        if (lower.endsWith(".mp3")) return "audio/mpeg";
        if (lower.endsWith(".wav")) return "audio/wav";
        if (lower.endsWith(".ogg")) return "audio/ogg";
        if (lower.endsWith(".m4a")) return "audio/mp4";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        if (lower.endsWith(".ttf")) return "font/ttf";
        if (lower.endsWith(".otf")) return "font/otf";
        if (lower.endsWith(".wasm")) return "application/wasm";
        return "application/octet-stream";
    }
}
