package cn.chuanma.game;

import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.SocketTimeoutException;
import java.net.URL;
import java.net.UnknownHostException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import javax.net.ssl.SSLException;

final class ModelRequest {
    private static final List<String> HEADERS = Arrays.asList("content-type", "authorization", "x-api-key", "anthropic-version", "x-goog-api-key", "api-key", "ark-beta-systemone-api");
    private volatile HttpURLConnection connection;
    private volatile boolean cancelled;

    void cancel() {
        cancelled = true;
        HttpURLConnection current = connection;
        if (current != null) current.disconnect();
    }

    static String message(Exception error) {
        if (error instanceof UnknownHostException) return "域名解析失败，请核对 API 地址";
        if (error instanceof SocketTimeoutException) return "模型响应超时，请稍后再试";
        if (error instanceof SSLException) return "TLS 安全连接失败，请检查站点证书和系统时间";
        if (error instanceof IllegalArgumentException) return "请检查 API 地址与协议";
        if (error instanceof IllegalStateException) return "模型响应过长，请使用简短回复的模型";
        return "网络连接失败，请检查网络、代理和接口地址";
    }

    String run(JSONObject data) throws Exception {
        URL url = new URL(data.getString("url"));
        String host = url.getHost(), path = url.getPath(), method = data.getString("method");
        boolean local = host.equals("127.0.0.1") || host.equals("localhost") || host.equals("[::1]");
        if (!("https".equals(url.getProtocol()) || (local && "http".equals(url.getProtocol()))) ||
            url.getUserInfo() != null || url.getRef() != null || url.getQuery() != null || host.isEmpty()) throw new IllegalArgumentException();
        boolean list = "GET".equals(method) && path.endsWith("/models");
        boolean call = "POST".equals(method) && (path.endsWith("/chat/completions") || path.endsWith("/responses") ||
                     path.endsWith("/messages") || path.endsWith(":generateContent") || path.endsWith(":rawPredict") ||
                     path.endsWith("/systemone") || path.endsWith("/decisions"));
        if (!list && !call) throw new IllegalArgumentException();
        byte[] body = data.getString("body").getBytes(StandardCharsets.UTF_8);
        if (body.length > 131072) throw new IllegalArgumentException();
        HttpURLConnection c = (HttpURLConnection) url.openConnection();
        connection = c;
        try {
            if (cancelled) throw new IOException();
            c.setInstanceFollowRedirects(false);
            c.setUseCaches(false);
            c.setConnectTimeout(16000);
            c.setReadTimeout(list ? 19000 : 54000);
            c.setRequestMethod(method);
            c.setRequestProperty("User-Agent", "Chuanma/3.3 Android");
            JSONObject pairs = data.getJSONObject("headers");
            for (Iterator<String> keys = pairs.keys(); keys.hasNext();) {
                String k = keys.next(), v = pairs.getString(k);
                if (!HEADERS.contains(k.toLowerCase(Locale.ROOT)) || v.indexOf('\n') >= 0 || v.indexOf('\r') >= 0) throw new IllegalArgumentException();
                c.setRequestProperty(k, v);
            }
            if (call) {
                c.setDoOutput(true);
                c.setFixedLengthStreamingMode(body.length);
                try (OutputStream out = c.getOutputStream()) { out.write(body); }
            }
            int status = c.getResponseCode();
            ByteArrayOutputStream bytes = new ByteArrayOutputStream();
            if (status < 300 || status >= 400) {
                try (InputStream in = status >= 400 ? c.getErrorStream() : c.getInputStream()) {
                    if (in != null) {
                        byte[] buffer = new byte[8192];
                        int n;
                        while (!cancelled && (n = in.read(buffer)) != -1) {
                            if (bytes.size() + n > 1048576) throw new IllegalStateException();
                            bytes.write(buffer, 0, n);
                        }
                    }
                }
            }
            return new JSONObject().put("status", status).put("text", bytes.toString("UTF-8")).toString();
        } finally { c.disconnect(); connection = null; }
    }
}
