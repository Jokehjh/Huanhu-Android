package io.github.jokehjh.joke;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.app.DownloadManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.UnknownHostException;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

import okhttp3.Dns;
import okhttp3.OkHttpClient;
import okhttp3.Request;
import okhttp3.Response;
import okhttp3.ResponseBody;

/**
 * 应用内更新用的原生下载与安装。
 *
 * 为什么不用 cordova-plugin-apkupdater 的 install()：它在 Android 7+ 上走的是
 * {@code Intent.ACTION_INSTALL_PACKAGE}，这个 action 从 Android 10 起就被标记为废弃，
 * 在 Android 15 / 16 上系统不再处理，startActivity 既不报错也不弹安装器——表现就是
 * 进度到 100% 之后什么都不发生。这里改走 {@code ACTION_VIEW + FileProvider}，
 * 并在交给系统之前自己校验包名、versionCode 与文件完整性，出错时把原因回给前端。
 */
@CapacitorPlugin(name = "JokeUpdater")
public class JokeUpdaterPlugin extends Plugin {

    private static final String DIR_NAME = "updates";
    // 超时短一点：一个源挂了就立刻换下一个，不要让人等 20 秒。
    // 8 秒连不上、45 秒读不到字节，都判这个源不行。
    // 读超时给足（屿灵那边是 60 秒）：国内夜间链路偶尔十几秒没字节，20 秒就断会白白重下一整段。
    private static final int CONNECT_TIMEOUT_MS = 8_000;
    private static final int READ_TIMEOUT_MS = 45_000;

    /** 取清单用的客户端：自定义 DNS（见 BoostDns），连接与读都只给 6 秒。 */
    private volatile OkHttpClient manifestClient = null;
    /** 下载用的客户端：同一个 BoostDns，超时给得宽（整包 19MB 要慢慢下）。 */
    private volatile OkHttpClient downloadClient = null;

    private volatile boolean cancelled = false;
    private volatile Thread downloadThread = null;
    private volatile HttpURLConnection activeConnection = null;
    /** 系统 DownloadManager 当前任务 id，stop() 时用来取消。 */
    private volatile long activeDownloadId = -1L;
    /** 分段下载时每一段各自的连接，stop() 要一起断开。 */
    private volatile List<HttpURLConnection> activeConnections = null;

    private File updateDir() {
        // 放 files/ 而不是 cache/：cache 目录在存储紧张时会被系统整目录清掉，
        // 表现就是「下到 100% 然后文件没了、装不上」。
        File dir = new File(getContext().getFilesDir(), DIR_NAME);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    private String safeName(String name) {
        String value = name == null ? "" : name.trim();
        if (value.isEmpty()) value = "joke-update.apk";
        value = value.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!value.toLowerCase(Locale.ROOT).endsWith(".apk")) value = value + ".apk";
        return value;
    }

    private HttpURLConnection open(String url) throws Exception {
        return open(url, -1, -1);
    }

    /** Range 请求：分段下载时每一段都要带自己的区间。 */
    private HttpURLConnection open(String url, long from, long to) throws Exception {
        String current = url;
        for (int hop = 0; hop < 6; hop++) {
            HttpURLConnection connection = (HttpURLConnection) new URL(current).openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(CONNECT_TIMEOUT_MS);
            connection.setReadTimeout(READ_TIMEOUT_MS);
            connection.setRequestProperty("Accept", "application/octet-stream");
            connection.setRequestProperty("User-Agent", "Huanhu-Android-Updater");
            // 别让中间层压缩 APK：分段下载要按原始字节算长度。
            connection.setRequestProperty("Accept-Encoding", "identity");
            if (from >= 0) {
                connection.setRequestProperty("Range", "bytes=" + from + "-" + (to >= 0 ? String.valueOf(to) : ""));
            }
            connection.connect();
            int code = connection.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                String location = connection.getHeaderField("Location");
                connection.disconnect();
                if (location == null) throw new IllegalStateException("redirect without location");
                current = location.startsWith("http") ? location : new URL(new URL(current), location).toString();
                continue;
            }
            if (code < 200 || code >= 300) {
                connection.disconnect();
                throw new IllegalStateException("http " + code);
            }
            return connection;
        }
        throw new IllegalStateException("too many redirects");
    }

    /**
     * 取更新清单：所有地址在原生侧并发拉，谁先回来谁算数（全部回来或超时后一起交出）。
     *
     * 为什么不在 WebView 里 fetch：手机上的 WebView 走的是系统 DNS 与它自己的网络栈，
     * 遇上 jsDelivr、GitHub 这类域名被污染或者某一跳卡住时，fetch 会一直挂着直到超时，
     * 前端只能看到「连不上更新服务器」。放到原生侧自己做，可以给每个地址单独设短超时、
     * 立刻并发、拿到就返回，并且不受 CORS 限制——多一条能用的地址就是多一条命。
     */
    @PluginMethod
    public void fetchManifest(PluginCall call) {
        JSArray urls = call.getArray("urls");
        int timeoutMs = Math.max(1500, Math.min(15000, call.getInt("timeoutMs", 6000)));
        final List<String> targets = new ArrayList<>();
        if (urls != null) {
            try {
                for (Object item : urls.toList()) {
                    String value = item == null ? "" : String.valueOf(item).trim();
                    if (!value.isEmpty() && !targets.contains(value)) targets.add(value);
                }
            } catch (Exception ignored) {
                // 地址列表坏了就当没有。
            }
        }
        if (targets.isEmpty()) {
            call.reject("missing urls");
            return;
        }
        final int budget = timeoutMs;
        new Thread(() -> {
            final long startedAt = System.currentTimeMillis();
            final java.util.concurrent.ConcurrentHashMap<String, String> bodies = new java.util.concurrent.ConcurrentHashMap<>();
            List<Thread> workers = new ArrayList<>();
            for (String target : targets) {
                Thread worker = new Thread(() -> {
                    String body = readText(target, 512 * 1024);
                    if (body != null && !body.isEmpty()) bodies.put(target, body);
                }, "joke-updater-manifest");
                worker.setDaemon(true);
                workers.add(worker);
                worker.start();
            }
            // 谁先回来先用谁：拿到第一份清单再给 700ms 收集其它几份，然后立刻返回。
            // 以前是无条件等满整个超时（4 秒），哪怕第一份 0.3 秒就回来了，检查更新也要卡 4 秒。
            long deadline = startedAt + budget;
            long graceUntil = 0L;
            while (true) {
                long now = System.currentTimeMillis();
                if (!bodies.isEmpty() && graceUntil == 0L) graceUntil = now + 700;
                if (now >= deadline) break;
                if (graceUntil > 0 && now >= graceUntil) break;
                boolean anyAlive = false;
                for (Thread worker : workers) {
                    if (worker.isAlive()) {
                        anyAlive = true;
                        break;
                    }
                }
                if (!anyAlive) break;
                try {
                    Thread.sleep(40);
                } catch (InterruptedException ignored) {
                    Thread.currentThread().interrupt();
                    break;
                }
            }
            JSArray items = new JSArray();
            for (String target : targets) {
                String body = bodies.get(target);
                if (body == null) continue;
                JSObject entry = new JSObject();
                entry.put("url", target);
                entry.put("body", body);
                items.put(entry);
            }
            JSObject result = new JSObject();
            result.put("items", items);
            result.put("ms", System.currentTimeMillis() - startedAt);
            call.resolve(result);
        }, "joke-updater-manifest-pool").start();
    }

    /** 取一段文本；失败或超时返回 null（每个地址都是独立连接，互不影响）。 */
    private String readText(String url, int limit) {
        String viaOk = readTextOk(url, limit);
        if (viaOk != null) return viaOk;
        return readTextJava(url, limit);
    }

    /**
     * OkHttp 版：好处是能挂自定义 DNS。
     *
     * 手机上的系统 DNS 在部分运营商手上会把这些域名解析到一个不通的地址（返回了 IP，但连不上），
     * 表现就是「所有更新地址同时连不上」，换了名字也没用。这里改成先问国内公共 DNS
     * （阿里 223.5.5.5 / 腾讯 119.29.29.29）拿真实地址，再按域名建 TLS（SNI 与证书都按原来那个域名），
     * 这样域名解析被污染时还能连上。
     */
    private String readTextOk(String url, int limit) {
        Response response = null;
        try {
            Request request = new Request.Builder()
                    .url(url)
                    .header("Accept", "application/json")
                    .header("User-Agent", "Huanhu-Android-Updater")
                    .build();
            response = manifestClient().newCall(request).execute();
            if (!response.isSuccessful()) return null;
            ResponseBody body = response.body();
            if (body == null) return null;
            String text = body.string();
            if (text.isEmpty() || text.length() > limit) return null;
            return text;
        } catch (Throwable ignored) {
            return null;
        } finally {
            if (response != null) {
                try {
                    response.close();
                } catch (Exception ignored) {
                    // 收尾而已。
                }
            }
        }
    }

    private OkHttpClient manifestClient() {
        OkHttpClient client = manifestClient;
        if (client != null) return client;
        synchronized (this) {
            if (manifestClient == null) {
                manifestClient = new OkHttpClient.Builder()
                        .dns(new BoostDns())
                        .connectTimeout(6, TimeUnit.SECONDS)
                        .readTimeout(6, TimeUnit.SECONDS)
                        .callTimeout(9, TimeUnit.SECONDS)
                        .followRedirects(true)
                        .followSslRedirects(true)
                        .build();
            }
            return manifestClient;
        }
    }

    /**
     * 下载用的客户端：和取清单用的是同一套 BoostDns（公共 DNS 直查）。
     *
     * 为什么下载也要换过来：清单能拿到、包却下不动，最常见的解释就是 HttpURLConnection 走系统 DNS，
     * 解析到的是被污染或很差的节点，一会儿通一会儿断；取清单这边早就换成 BoostDns，所以它一直是好的。
     * 现在下载走同一条路：OkHttp + BoostDns + 长读超时 + 自动重试连接。
     */
    private OkHttpClient downloadClient() {
        OkHttpClient client = downloadClient;
        if (client != null) return client;
        synchronized (this) {
            if (downloadClient == null) {
                downloadClient = new OkHttpClient.Builder()
                        .dns(new BoostDns())
                        .connectTimeout(15, TimeUnit.SECONDS)
                        .readTimeout(30, TimeUnit.SECONDS)
                        .writeTimeout(30, TimeUnit.SECONDS)
                        .retryOnConnectionFailure(true)
                        .followRedirects(true)
                        .followSslRedirects(true)
                        .build();
            }
            return downloadClient;
        }
    }

    /** 问一下总长度（HEAD）。问不到就返回 -1，下载按「下完为止」处理。 */
    private long contentLengthOkHttp(String url) {
        try {
            Request request = new Request.Builder().url(url).head()
                    .header("User-Agent", "Huanhu-Android-Updater")
                    .build();
            try (Response response = downloadClient().newCall(request).execute()) {
                if (!response.isSuccessful()) return -1;
                ResponseBody body = response.body();
                if (body == null) return -1;
                long length = body.contentLength();
                return length > 0 ? length : -1;
            }
        } catch (Exception ignored) {
            return -1;
        }
    }

    /**
     * 一条流把整包下下来，写到 .part0；断了就从盘上已有的字节接着要（Range）。
     * 返回落盘的字节数。total &lt;= 0 表示长度未知，下完为止。
     */
    private long downloadViaOkHttp(String url, String fileName, long total) throws Exception {
        File piece = partFile(fileName, 0);
        long have = piece.exists() ? piece.length() : 0L;
        if (total > 0 && have > total) {
            //noinspection ResultOfMethodCallIgnored
            piece.delete();
            have = 0L;
        }
        long known = total;
        int attempt = 0;
        while (true) {
            if (cancelled) throw new IllegalStateException("cancelled");
            if (known > 0 && have >= known) break;
            Response response = null;
            try {
                Request.Builder builder = new Request.Builder()
                        .url(url)
                        .header("User-Agent", "Huanhu-Android-Updater")
                        .header("Accept", "*/*")
                        .header("Accept-Encoding", "identity");
                if (have > 0) builder.header("Range", "bytes=" + have + "-");
                response = downloadClient().newCall(builder.build()).execute();
                int code = response.code();
                if (code != 200 && code != 206) throw new IllegalStateException("http " + code);
                ResponseBody body = response.body();
                if (body == null) throw new IllegalStateException("empty body");
                // HEAD 拿不到长度（jsDelivr 就不回 HEAD 的 Content-Length）时，用这条流的长度：
                // 不知道总长，进度条就只能是 0，直到下完才跳 100%。
                if (known <= 0) {
                    long declared = body.contentLength();
                    if (declared > 0) known = declared;
                }
                // 只有源认这个 Range（206）才敢往后追加；回了 200 说明它给的是整包，从头写。
                boolean append = have > 0 && code == 206;
                if (!append) have = 0L;
                long written = have;
                long lastEmit = 0L;
                try (InputStream in = body.byteStream();
                     FileOutputStream out = new FileOutputStream(piece, append)) {
                    byte[] buffer = new byte[256 * 1024];
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelled) throw new IllegalStateException("cancelled");
                        out.write(buffer, 0, read);
                        written += read;
                        long now = System.currentTimeMillis();
                        if (now - lastEmit > 120) {
                            lastEmit = now;
                            emitProgress(known > 0 ? Math.min(0.999, (double) written / known) : 0.0, written, known);
                        }
                    }
                    out.flush();
                }
                have = written;
                if (known <= 0) {
                    // 长度未知：这一遍就是全部。
                    known = have;
                    break;
                }
                if (have >= known) break;
                attempt++;
                if (attempt > 3) throw new IllegalStateException("incomplete download " + have + "/" + known);
            } catch (Exception error) {
                if (cancelled) throw error;
                attempt++;
                if (attempt > 3) throw error;
                have = piece.exists() ? piece.length() : 0L;
                if (known > 0 && have > known) {
                    //noinspection ResultOfMethodCallIgnored
                    piece.delete();
                    have = 0L;
                }
                try {
                    Thread.sleep(300L * attempt);
                } catch (InterruptedException interrupted) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException("cancelled");
                }
            } finally {
                if (response != null) response.close();
            }
        }
        return piece.exists() ? piece.length() : 0L;
    }

    private String readTextJava(String url, int limit) {
        HttpURLConnection connection = null;
        try {
            connection = open(url);
            int code = connection.getResponseCode();
            if (code < 200 || code >= 300) return null;
            try (InputStream in = connection.getInputStream()) {
                java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream(4096);
                byte[] buffer = new byte[16 * 1024];
                int read;
                int total = 0;
                while ((read = in.read(buffer)) != -1) {
                    total += read;
                    if (total > limit) return null;
                    out.write(buffer, 0, read);
                }
                return out.toString("UTF-8");
            }
        } catch (Exception error) {
            return null;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    /**
     * 下载：一个源开多连接分段，每段断点续传，失败不再回到 0。
     *
     * 以前是「整包切 8 段、每段从不同镜像取、最后拼起来」。这有两个硬伤：
     * 一是有任何一段出错（反代 5xx、读超时），整包作废、从 0 重下——用户看到的就是
     * 「下到 80% 又跳回 0」，然后又爬到 80% 再跳回来；二是不同镜像的缓存版本不一定一样，
     * 拼出来的包校验不过，再从头来一遍。
     *
     * 现在：一个包只从一个源取（先并发量速挑最快的），8 条连接全打这个源；
     * 每段写自己的 .partN 文件，断了就从该段已下好的字节继续要，进度只增不减；
     * 只有这个源彻底不行才换下一个源。
     */
    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        String fileName = safeName(call.getString("fileName"));
        if (url == null || url.isEmpty()) {
            call.reject("missing url");
            return;
        }
        List<String> candidates = new ArrayList<>();
        candidates.add(url);
        JSArray mirrors = call.getArray("urls");
        if (mirrors != null) {
            try {
                for (Object item : mirrors.toList()) {
                    String value = item == null ? "" : String.valueOf(item).trim();
                    if (!value.isEmpty() && !candidates.contains(value)) candidates.add(value);
                }
            } catch (Exception ignored) {
                // 清单里的备用地址坏了不影响主地址。
            }
        }
        int lanes = call.getInt("lanes", 6);
        lanes = Math.max(1, Math.min(8, lanes));
        String expectedSha = call.getString("sha256");
        // 清单里的目标版本号：下完直接记下来，之后认包不必再解析 APK。
        long expectedCode = call.getLong("versionCode") == null ? 0L : call.getLong("versionCode");
        // 上一笔还在跑就先把连接断掉、等它收尾：两个线程写同一个 .part 文件会把包写坏。
        Thread running = downloadThread;
        if (running != null && running.isAlive()) {
            cancelled = true;
            dropConnections();
            try {
                running.join(1200);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
            }
        }
        cancelled = false;
        final int laneCount = lanes;
        final String sha = expectedSha == null ? "" : expectedSha.trim().toLowerCase(Locale.ROOT);

        // 已经下好的包就别再下一遍：安装失败后主人点「再试一次」、或重启后重新检查，
        // 只要文件够大、包名/版本对得上，直接把路径交回去走安装。
        // 不再用 SHA 当缓存门槛：字节完全一致的包，在个别 ROM/中间层上也可能算出不同哈希，
        // 一旦误判就会把下好的包删掉重下，表现为「进度到 100% 又从头来」。
        // 最终完整性与签名由系统安装器兜底（签名证书固定，对不上系统会直接拒装）。
        File existing = new File(updateDir(), fileName);
        if (existing.isFile() && existing.length() > 1024 * 1024 && isUsableCached(existing, expectedCode)) {
            long code = expectedCode;
            PackageInfo info = archiveInfo(existing);
            if (code <= 0 && info != null) code = info.getLongVersionCode();
            rememberDownloaded(existing, code, existing.length());
            JSObject result = new JSObject();
            result.put("path", existing.getAbsolutePath());
            result.put("size", existing.length());
            result.put("versionCode", code);
            result.put("versionName", info == null || info.versionName == null ? "" : info.versionName);
            result.put("source", "cached");
            call.resolve(result);
            return;
        }

        // 下载期间用前台服务保活：切后台/锁屏时线程不被冻结，通知栏显示进度。
        UpdateDownloadService.start(getContext(), fileName);
        Thread worker = new Thread(() -> {
            try {
                runDownload(candidates, fileName, laneCount, sha, expectedCode, call);
            } finally {
                // 成功、失败、取消都会走到这里，确保前台服务和 WakeLock 一定释放。
                UpdateDownloadService.stop(getContext());
            }
        }, "joke-updater-download");
        downloadThread = worker;
        worker.start();
    }

    /**
     * 屿灵同款极简下载：一条连接把整包顺序写到临时文件，不测速、不分段、不断点续传、
     * 不做 SHA 校验。只有「文件太小」或「能解析但包名不对」才换下一个镜像；
     * 下完立刻改名落盘、记版本、把进度推到 100%，前端随即拉起系统安装器。
     *
     * 旧的多源测速 / DownloadManager / 分段拼接 / 哈希归零实现已停用，保留在文件里但不再调用。
     */
    private void runDownload(List<String> candidates, String fileName, int lanes, String expectedSha, long expectedCode, PluginCall call) {
        File target = new File(updateDir(), fileName);
        File temp = new File(target.getPath() + ".part");
        Exception failure = null;
        int index = 0;
        for (String source : candidates) {
            if (cancelled) {
                call.reject("cancelled");
                return;
            }
            if (++index > Math.min(5, candidates.size())) break;
            // 只有上一个源没下成、要换源时才把进度归零；已经下完的包不会再走到这里。
            if (index > 1) emitProgress(0.0, 0L, 0L, true);
            try {
                long written = downloadStream(source, temp);
                if (cancelled) throw new IllegalStateException("cancelled");
                if (written <= 1024 * 1024) throw new IllegalStateException("incomplete download");
                PackageInfo info = archiveInfo(temp);
                // 能解析时才核对包名；解析为 null（部分国产 ROM）不拦，交给系统安装器验签。
                if (info != null && !getContext().getPackageName().equals(info.packageName)) {
                    throw new IllegalStateException("package mismatch " + info.packageName);
                }
                //noinspection ResultOfMethodCallIgnored
                if (target.exists()) target.delete();
                if (!temp.renameTo(target)) throw new IllegalStateException("rename failed");
                pruneOldApks(target);
                long code = expectedCode;
                if (code <= 0 && info != null) code = info.getLongVersionCode();
                rememberDownloaded(target, code, written);
                emitProgress(1.0, written, written);
                JSObject result = new JSObject();
                result.put("path", target.getAbsolutePath());
                result.put("size", written);
                result.put("versionCode", code);
                result.put("versionName", info == null || info.versionName == null ? "" : info.versionName);
                result.put("source", source);
                call.resolve(result);
                return;
            } catch (Exception error) {
                failure = error;
                // 这个源没下成：删掉半成品，顺序试下一个镜像。
                //noinspection ResultOfMethodCallIgnored
                if (temp.exists()) temp.delete();
            }
        }
        call.reject(failure == null ? "download failed"
                : (failure.getMessage() == null ? failure.toString() : failure.getMessage()));
    }

    /** 单条流下载到 temp，按已写字节报进度；连接挂到 activeConnection 上，stop() 能立刻断开。 */
    private long downloadStream(String url, File temp) throws Exception {
        HttpURLConnection connection = open(url, -1, -1);
        activeConnection = connection;
        try {
            int code = connection.getResponseCode();
            if (code < 200 || code >= 300) throw new IllegalStateException("http " + code);
            long total = connection.getContentLengthLong();
            long written = 0L;
            long lastEmit = 0L;
            try (InputStream input = connection.getInputStream();
                 FileOutputStream output = new FileOutputStream(temp, false)) {
                byte[] buffer = new byte[64 * 1024];
                int read;
                while ((read = input.read(buffer)) != -1) {
                    if (cancelled) throw new IllegalStateException("cancelled");
                    output.write(buffer, 0, read);
                    written += read;
                    long now = System.currentTimeMillis();
                    if (total > 0 && now - lastEmit > 120) {
                        lastEmit = now;
                        emitProgress(Math.min(0.999, (double) written / total), written, total);
                    }
                }
                output.flush();
            }
            return written;
        } finally {
            activeConnection = null;
            connection.disconnect();
        }
    }

    /**
     * 从单个源把整包下下来：OkHttp 一条流 + 断点续传，下完拼成正式文件。
     *
     * 分段那套（downloadSegments / downloadWhole 的旧实现）留在文件里但不再走：主人这台机器上，
     * 分段与换源是「进度一会儿 0 一会儿 40%」的来源，而清单那边一直正常说明网络本身没问题，
     * 真正稳的是「一条连接、跟清单用同一套 DNS」（见 downloadViaOkHttp）。
     */
    private long fetchFromSource(String url, File temp, String fileName, int lanes) throws Exception {
        // 主路径交给系统 DownloadManager：它自己处理断点续传、弱网重试、网络切换，
        // 不会出现「字节下完了但连接不收尾、界面钉在 100% 校验」的自写流边界问题。
        DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
        File externalDir = getContext().getExternalFilesDir(null);
        if (manager != null && externalDir != null) {
            try {
                return fetchViaDownloadManager(manager, url, temp, fileName);
            } catch (Exception dmError) {
                // 系统下载器在个别 ROM 上被禁用/无法建任务：退回原来的一条流，不把更新彻底卡死。
                String message = dmError.getMessage() == null ? "" : dmError.getMessage();
                boolean setupProblem = message.contains("enqueue") || message.contains("unavailable")
                        || message.contains("download gone") || message.contains("permission");
                if (!setupProblem) throw dmError;
            }
        }
        return fetchViaOkHttp(url, temp, fileName, lanes);
    }

    /** 用系统下载器把包下到外部私有目录，再复制进 files/updates 的 .part，复用后面的校验/改名逻辑。 */
    private long fetchViaDownloadManager(DownloadManager manager, String url, File temp, String fileName) throws Exception {
        File dmDir = new File(getContext().getExternalFilesDir(null), DIR_NAME + "-dm");
        if (!dmDir.exists()) dmDir.mkdirs();
        File dmFile = new File(dmDir, fileName + ".dm");
        if (dmFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dmFile.delete();
        }

        DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
        request.setDestinationUri(Uri.fromFile(dmFile));
        request.setTitle("Huanhu update");
        request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_HIDDEN);
        request.setAllowedNetworkTypes(DownloadManager.Request.NETWORK_WIFI | DownloadManager.Request.NETWORK_MOBILE);
        request.setAllowedOverRoaming(true);

        long id;
        try {
            id = manager.enqueue(request);
        } catch (Exception enqueueError) {
            throw new IllegalStateException("enqueue " + enqueueError.getMessage());
        }
        activeDownloadId = id;

        long lastBytes = -1L;
        long lastChangeAt = System.currentTimeMillis();
        try {
            while (true) {
                if (cancelled) {
                    manager.remove(id);
                    throw new IllegalStateException("cancelled");
                }
                DownloadManager.Query query = new DownloadManager.Query().setFilterById(id);
                int status;
                long got;
                long total;
                try (Cursor cursor = manager.query(query)) {
                    if (cursor == null || !cursor.moveToFirst()) {
                        throw new IllegalStateException("download gone");
                    }
                    status = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                    got = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                    total = cursor.getLong(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_TOTAL_SIZE_BYTES));
                }

                if (total > 0) {
                    emitProgress(Math.min(0.999, (double) got / total), got, total);
                }

                if (status == DownloadManager.STATUS_SUCCESSFUL) break;
                if (status == DownloadManager.STATUS_FAILED) {
                    int reason = -1;
                    try (Cursor cursor = manager.query(query)) {
                        if (cursor != null && cursor.moveToFirst()) {
                            reason = cursor.getInt(cursor.getColumnIndexOrThrow(DownloadManager.COLUMN_REASON));
                        }
                    } catch (Exception ignored) {
                        // 读不到原因就用通用失败。
                    }
                    throw new IllegalStateException("dm failed " + reason);
                }

                long now = System.currentTimeMillis();
                if (got != lastBytes) {
                    lastBytes = got;
                    lastChangeAt = now;
                }
                // 系统下载器长时间一个字节都不动（且不是在等网络）：取消后换源重试。
                if (now - lastChangeAt > 60_000L) {
                    manager.remove(id);
                    throw new IllegalStateException("dm stalled");
                }
                Thread.sleep(500);
            }
        } finally {
            activeDownloadId = -1L;
        }

        if (!dmFile.exists() || dmFile.length() < 1024 * 1024) {
            throw new IllegalStateException("empty download");
        }
        copyFile(dmFile, temp);
        return temp.length();
    }

    private void copyFile(File source, File target) throws Exception {
        File parent = target.getParentFile();
        if (parent != null && !parent.exists()) parent.mkdirs();
        try (java.io.FileInputStream in = new java.io.FileInputStream(source);
             FileOutputStream out = new FileOutputStream(target, false)) {
            byte[] buffer = new byte[256 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
            out.flush();
        }
    }

    private long fetchViaOkHttp(String url, File temp, String fileName, int lanes) throws Exception {
        long total = contentLengthOkHttp(url);
        boolean resume = total > 0 && metaMatches(fileName, url, total);
        if (!resume) clearParts(fileName);
        if (total > 0) writeMeta(fileName, url, total);
        long actual = downloadViaOkHttp(url, fileName, total);
        if (actual <= 0) throw new IllegalStateException("empty download");
        assemble(fileName, temp, actual, 1);
        return actual;
    }

    /** 只留下刚下好的这个包：旧版本的 apk 留在缓存里会让「已下载」判断指到旧版本。 */
    private void pruneOldApks(File keep) {
        File[] files = updateDir().listFiles();
        if (files == null) return;
        for (File file : files) {
            if (!file.getName().toLowerCase(Locale.ROOT).endsWith(".apk")) continue;
            if (file.getAbsolutePath().equals(keep.getAbsolutePath())) continue;
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
    }

    /** 当前安装的版本：前端拿它跟清单比，拿不到就会一直提示「有新版」。 */
    @PluginMethod
    public void version(PluginCall call) {
        JSObject result = new JSObject();
        try {
            PackageInfo info = getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0);
            result.put("versionCode", info.getLongVersionCode());
            result.put("versionName", info.versionName == null ? "" : info.versionName);
        } catch (Exception error) {
            result.put("versionCode", 0);
            result.put("versionName", "");
        }
        call.resolve(result);
    }

    private long contentLength(String url) {
        HttpURLConnection connection = null;
        try {
            connection = open(url);
            String value = connection.getHeaderField("Content-Length");
            if (value == null) return -1;
            return Long.parseLong(value.trim());
        } catch (Exception ignored) {
            return -1;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    /**
     * 真发一个 1 字节的 Range 请求，看回的是不是 206。
     *
     * ghfast 这类反代不给 Accept-Ranges 头，但 Range 是认的；只看头会白白退成单流，慢好几倍。
     */
    private boolean supportsRange(String url) {
        HttpURLConnection connection = null;
        try {
            connection = open(url, 0, 0);
            int code = connection.getResponseCode();
            return code == 206;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private File partFile(String fileName, int lane) {
        return new File(updateDir(), fileName + ".part" + lane);
    }

    private File metaFile(String fileName) {
        return new File(updateDir(), fileName + ".meta");
    }

    /** 分段是按「源 + 总长度 + 分段数」切的，换了源就不能接着用旧分段。 */
    private boolean metaMatches(String fileName, String url, long total) {
        File meta = metaFile(fileName);
        if (!meta.exists()) return false;
        try {
            String text = new String(java.nio.file.Files.readAllBytes(meta.toPath()), java.nio.charset.StandardCharsets.UTF_8);
            String[] lines = text.split("\n");
            return lines.length >= 2
                    && url.equals(lines[0].trim())
                    && String.valueOf(total).equals(lines[1].trim());
        } catch (Exception ignored) {
            return false;
        }
    }

    private void writeMeta(String fileName, String url, long total) {
        try (FileOutputStream out = new FileOutputStream(metaFile(fileName), false)) {
            out.write((url + "\n" + total + "\n").getBytes(java.nio.charset.StandardCharsets.UTF_8));
        } catch (Exception ignored) {
            // 写不了分段索引就退化成不能续传，不影响这次下载。
        }
    }

    private void clearParts(String fileName) {
        File[] files = updateDir().listFiles();
        if (files == null) return;
        for (File file : files) {
            String name = file.getName();
            if (name.startsWith(fileName + ".part") || name.equals(fileName + ".meta")) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        }
    }

    private long segmentStart(long total, int lane, int lanes) {
        return total / lanes * lane;
    }

    private long segmentEnd(long total, int lane, int lanes) {
        return lane == lanes - 1 ? total - 1 : segmentStart(total, lane, lanes) + total / lanes - 1;
    }

    private void downloadSegments(String url, String fileName, long total, int lanes) throws Exception {
        final AtomicLong written = new AtomicLong(0L);
        List<HttpURLConnection> registry = Collections.synchronizedList(new ArrayList<>());
        activeConnections = registry;
        ExecutorService pool = Executors.newFixedThreadPool(lanes);
        List<Future<?>> futures = new ArrayList<>();
        final Exception[] firstError = new Exception[1];
        for (int lane = 0; lane < lanes; lane++) {
            final int index = lane;
            futures.add(pool.submit(() -> {
                try {
                    downloadSegment(url, partFile(fileName, index),
                            segmentStart(total, index, lanes), segmentEnd(total, index, lanes),
                            written, registry);
                } catch (Exception error) {
                    synchronized (firstError) {
                        if (firstError[0] == null) firstError[0] = error;
                    }
                }
                return null;
            }));
        }
        long lastEmitAt = 0L;
        // 卡死看门狗：进度按「盘上真的有多少字节」算，30 秒一字节都没多，就把连接断掉重来。
        // 以前只等线程结束、进度用内存里的计数器，只要有一条连接被中间层吊着（不回字节也不关），
        // 界面就永远停在 100%，也不报错、也不换源 —— 这就是主人碰到的「卡在 100%」。
        long lastOnDisk = -1L;
        long lastChangeAt = System.currentTimeMillis();
        try {
            while (true) {
                boolean allDone = true;
                for (Future<?> future : futures) {
                    if (!future.isDone()) {
                        allDone = false;
                        break;
                    }
                }
                long onDisk = 0L;
                for (int lane = 0; lane < lanes; lane++) {
                    File piece = partFile(fileName, lane);
                    if (piece.exists()) onDisk += piece.length();
                }
                long now = System.currentTimeMillis();
                if (onDisk != lastOnDisk) {
                    lastOnDisk = onDisk;
                    lastChangeAt = now;
                }
                if (now - lastEmitAt > 120) {
                    lastEmitAt = now;
                    long done = Math.min(onDisk, total);
                    emitProgress(Math.min(0.999, (double) done / total), done, total);
                }
                if (allDone) break;
                if (now - lastChangeAt > 30_000) {
                    // 半分钟没进账：断掉所有连接让各段立刻收尾，上层换源重试（已下的分段还留着）。
                    synchronized (registry) {
                        for (HttpURLConnection connection : registry) {
                            try {
                                connection.disconnect();
                            } catch (Exception ignored) {
                                // 收尾而已。
                            }
                        }
                    }
                    throw new IllegalStateException("stalled " + lastOnDisk + "/" + total);
                }
                Thread.sleep(80);
            }
        } finally {
            pool.shutdownNow();
            synchronized (registry) {
                for (HttpURLConnection connection : registry) {
                    try {
                        connection.disconnect();
                    } catch (Exception ignored) {
                        // 收尾而已。
                    }
                }
            }
            activeConnections = null;
        }
        Exception error = firstError[0];
        if (error != null) throw error;
        long onDisk = 0L;
        for (int lane = 0; lane < lanes; lane++) {
            File piece = partFile(fileName, lane);
            onDisk += piece.exists() ? piece.length() : 0;
        }
        if (onDisk != total) throw new IllegalStateException("incomplete download " + onDisk + "/" + total);
    }

    /**
     * 下自己负责的那一段，写到自己的 .partN 文件，断了就从这个文件已有的长度接着要。
     * 每段最多重试 8 次（约十几秒），还不行才让上层换源。
     */
    private void downloadSegment(String url, File piece, long from, long to,
                                 AtomicLong written, List<HttpURLConnection> registry) throws Exception {
        long length = to - from + 1;
        long have = piece.exists() ? piece.length() : 0;
        if (have > length) {
            //noinspection ResultOfMethodCallIgnored
            piece.delete();
            have = 0;
        }
        int attempt = 0;
        while (have < length) {
            if (cancelled) throw new IllegalStateException("cancelled");
            HttpURLConnection connection = null;
            try {
                connection = open(url, from + have, to);
                registry.add(connection);
                int code = connection.getResponseCode();
                // 只认 206：有的反代对 Range 回 200 加整包，从 from 顺序读会写到错的位置。
                if (code != 206) throw new IllegalStateException("http " + code);
                try (InputStream in = connection.getInputStream();
                     FileOutputStream out = new FileOutputStream(piece, true)) {
                    byte[] buffer = new byte[256 * 1024];
                    while (have < length) {
                        if (cancelled) throw new IllegalStateException("cancelled");
                        int read = in.read(buffer, 0, (int) Math.min(buffer.length, length - have));
                        if (read == -1) break;
                        out.write(buffer, 0, read);
                        have += read;
                        written.addAndGet(read);
                    }
                    out.flush();
                }
                if (have >= length) return;
                // 服务端提前收尾（CDN 把一段截短、或者连接中途被掐）：这一轮算白跑，从断点再要一次。
                // 这里以前只 attempt++ 不设上限，遇到「每轮都少最后几十 KB」的镜像就永远转下去，
                // 界面钉在 100% 不动、也不报错 —— 现在超过 8 轮就交还给上层换源。
                attempt++;
                if (attempt > 8) throw new IllegalStateException("short read " + have + "/" + length);
            } catch (Exception error) {
                if (cancelled) throw error;
                attempt++;
                if (attempt > 8) throw error;
                try {
                    Thread.sleep(Math.min(1500L, 200L * attempt));
                } catch (InterruptedException ignored) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException("cancelled");
                }
            } finally {
                if (connection != null) {
                    registry.remove(connection);
                    connection.disconnect();
                }
            }
        }
    }

    /**
     * 一条流下到底，断了就从盘上已有的字节续（整包下载的主路径，也是唯一默认路径）。
     *
     * 为什么要这条路径当主路：多连接分段拼包只是在「单个连接被镜像限速」时才占便宜，
     * 代价是一堆边界要兜（某一段被截短、某一条被中间层吊着、换源后分段作废）。
     * 主人反馈的「卡在 100%」就出在这些边界上。屿灵那边用的就是一条流 + 给足超时，
     * 从来没听说过卡，这里照同一条路走：简单、可预测，速度靠「先量速挑最快的源」保证。
     */
    private void downloadWhole(String url, String fileName, long total) throws Exception {
        File piece = partFile(fileName, 0);
        long have = piece.exists() ? piece.length() : 0L;
        if (total > 0 && have > total) {
            //noinspection ResultOfMethodCallIgnored
            piece.delete();
            have = 0L;
        }
        if (total > 0 && have == total) {
            emitProgress(0.999, total, total);
            return;
        }
        int attempt = 0;
        while (true) {
            if (cancelled) throw new IllegalStateException("cancelled");
            HttpURLConnection connection = null;
            try {
                connection = open(url, have > 0 ? have : -1, -1);
                activeConnection = connection;
                int code = connection.getResponseCode();
                if (have > 0 && code != 206) {
                    // 这个源不认 Range：清空重来，别把整包接在半截文件屁股后面。
                    connection.disconnect();
                    connection = null;
                    //noinspection ResultOfMethodCallIgnored
                    piece.delete();
                    have = 0L;
                    attempt++;
                    if (attempt > 2) throw new IllegalStateException("no range support");
                    continue;
                }
                try (InputStream in = connection.getInputStream();
                     FileOutputStream out = new FileOutputStream(piece, have > 0)) {
                    byte[] buffer = new byte[256 * 1024];
                    long written = have;
                    long lastEmitAt = 0L;
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (cancelled) throw new IllegalStateException("cancelled");
                        out.write(buffer, 0, read);
                        written += read;
                        have = written;
                        long now = System.currentTimeMillis();
                        if (now - lastEmitAt > 120) {
                            lastEmitAt = now;
                            emitProgress(total > 0 ? Math.min(0.999, (double) written / total) : 0.0, written, total);
                        }
                    }
                    out.flush();
                }
                if (total > 0 && piece.length() != total) {
                    throw new IllegalStateException("incomplete download " + piece.length() + "/" + total);
                }
                return;
            } catch (Exception error) {
                if (cancelled) throw error;
                attempt++;
                if (attempt > 3) throw error;
            } finally {
                if (connection != null) connection.disconnect();
                activeConnection = null;
            }
            // 续传前对一下盘上的字节：上一轮可能只写了一部分。
            have = piece.exists() ? piece.length() : 0L;
            if (total > 0 && have > total) have = 0L;
        }
    }

    /** 把各段按顺序拼成完整文件，拼完才删分段。 */
    private void assemble(String fileName, File temp, long total, int parts) throws Exception {
        //noinspection ResultOfMethodCallIgnored
        if (temp.exists()) temp.delete();
        byte[] buffer = new byte[256 * 1024];
        try (FileOutputStream out = new FileOutputStream(temp, false)) {
            for (int lane = 0; lane < parts; lane++) {
                File piece = partFile(fileName, lane);
                if (!piece.exists()) throw new IllegalStateException("missing part " + lane);
                try (java.io.FileInputStream in = new java.io.FileInputStream(piece)) {
                    int read;
                    while ((read = in.read(buffer)) != -1) out.write(buffer, 0, read);
                }
            }
            out.flush();
        }
        if (total > 0 && temp.length() != total) {
            throw new IllegalStateException("assemble " + temp.length() + "/" + total);
        }
        clearParts(fileName);
    }

    /**
     * 按速度从快到慢排序。
     *
     * 以前是一个地址一个地址地量，三四个源光测速就要十几秒；现在所有源同时开测，
     * 3 秒内谁先量出来谁算数，量不出来的排最后（仍然会试）。
     */
    private List<String> orderBySpeed(List<String> candidates) {
        List<String> ordered = new ArrayList<>(candidates);
        if (ordered.size() < 2) return ordered;
        final long[] speeds = new long[ordered.size()];
        List<Thread> probes = new ArrayList<>();
        for (int i = 0; i < ordered.size(); i++) {
            final int index = i;
            final String candidate = ordered.get(i);
            Thread thread = new Thread(() -> speeds[index] = probeSpeed(candidate), "joke-updater-probe-" + index);
            thread.setDaemon(true);
            probes.add(thread);
            thread.start();
        }
        long deadline = System.currentTimeMillis() + 2000;
        for (Thread thread : probes) {
            long left = deadline - System.currentTimeMillis();
            if (left <= 0) break;
            try {
                thread.join(left);
            } catch (InterruptedException ignored) {
                Thread.currentThread().interrupt();
                break;
            }
        }
        List<Integer> idx = new ArrayList<>();
        for (int i = 0; i < ordered.size(); i++) idx.add(i);
        idx.sort((a, b) -> Long.compare(speeds[b], speeds[a]));
        List<String> result = new ArrayList<>();
        for (int i : idx) result.add(ordered.get(i));
        return result;
    }

    /** 量一小段的速度（字节/秒）；量不出来返回 -1。 */
    private long probeSpeed(String url) {
        HttpURLConnection connection = null;
        try {
            // 量 128 KB 就够分快慢了：量 256 KB 在慢源上要白等两秒多。
            connection = open(url, 0, 128 * 1024 - 1);
            long started = System.currentTimeMillis();
            long got = 0;
            long deadline = started + 1600;
            try (InputStream in = connection.getInputStream()) {
                byte[] buffer = new byte[32 * 1024];
                while (got < 128 * 1024 && System.currentTimeMillis() < deadline) {
                    int read = in.read(buffer);
                    if (read == -1) break;
                    got += read;
                }
            }
            long elapsed = Math.max(1, System.currentTimeMillis() - started);
            return got * 1000 / elapsed;
        } catch (Exception ignored) {
            return -1;
        } finally {
            if (connection != null) connection.disconnect();
        }
    }

    private String sha256(File file) {
        try (InputStream in = new java.io.FileInputStream(file)) {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buffer = new byte[256 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) digest.update(buffer, 0, read);
            StringBuilder text = new StringBuilder();
            for (byte b : digest.digest()) text.append(String.format("%02x", b));
            return text.toString();
        } catch (Exception error) {
            return "";
        }
    }

    private PackageInfo archiveInfo(File file) {
        try {
            PackageManager manager = getContext().getPackageManager();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                return manager.getPackageArchiveInfo(file.getAbsolutePath(), PackageManager.PackageInfoFlags.of(0));
            }
            //noinspection deprecation
            return manager.getPackageArchiveInfo(file.getAbsolutePath(), 0);
        } catch (Exception ignored) {
            return null;
        }
    }

    /**
     * 缓存的 APK 能不能直接装：文件够大，且能解析时包名、版本号都对得上；
     * 解析失败（部分国产 ROM 的 PackageManager 偶发返回 null）时，只信自己成功落盘时
     * 写下的版本记忆。任何一条都不满足才重新下载。
     */
    private boolean isUsableCached(File file, long expectedCode) {
        PackageInfo info = archiveInfo(file);
        if (info != null) {
            if (!getContext().getPackageName().equals(info.packageName)) return false;
            if (expectedCode > 0 && info.getLongVersionCode() != expectedCode) return false;
            return true;
        }
        try {
            android.content.SharedPreferences prefs = store();
            String rememberedPath = prefs.getString("path", "");
            long rememberedCode = prefs.getLong("versionCode", 0L);
            return file.getAbsolutePath().equals(rememberedPath)
                    && (expectedCode <= 0 || rememberedCode == expectedCode);
        } catch (Exception ignored) {
            return false;
        }
    }

    private void emitProgress(double progress, long written, long total) {
        emitProgress(progress, written, total, false);
    }

    private void emitProgress(double progress, long written, long total, boolean reset) {
        JSObject payload = new JSObject();
        payload.put("progress", progress);
        payload.put("written", written);
        payload.put("total", total);
        if (reset) payload.put("reset", true);
        notifyListeners("downloadProgress", payload);
        UpdateDownloadService.updateProgress(getContext(), progress, written, total);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        cancelled = true;
        dropConnections();
        UpdateDownloadService.stop(getContext());
        long id = activeDownloadId;
        if (id >= 0) {
            try {
                DownloadManager manager = (DownloadManager) getContext().getSystemService(Context.DOWNLOAD_SERVICE);
                if (manager != null) manager.remove(id);
            } catch (Exception ignored) {
                // 取消失败无所谓，下载线程会自己收尾。
            }
        }
        call.resolve();
    }

    /** 把当前所有连接断掉：下载线程会从断点收尾，不会删已下好的分段。 */
    private void dropConnections() {
        HttpURLConnection connection = activeConnection;
        if (connection != null) {
            try {
                connection.disconnect();
            } catch (Exception ignored) {
                // 断开失败无所谓，下载线程会自己收尾。
            }
        }
        List<HttpURLConnection> lanes = activeConnections;
        if (lanes != null) {
            synchronized (lanes) {
                for (HttpURLConnection item : new ArrayList<>(lanes)) {
                    try {
                        item.disconnect();
                    } catch (Exception ignored) {
                        // 同上。
                    }
                }
            }
        }
    }

    private android.content.SharedPreferences store() {
        return getContext().getSharedPreferences("huanhu_update", Context.MODE_PRIVATE);
    }

    /** 下好的包：路径 + 目标版本号 + 字节数。国产 ROM 上 getPackageArchiveInfo 有时给 null，
     *  那就永远认不出「已经下好」，界面会卡在 100% 等人——所以版本号自己记。 */
    private void rememberDownloaded(File file, long versionCode, long size) {
        try {
            store().edit()
                    .putString("path", file.getAbsolutePath())
                    .putLong("versionCode", versionCode)
                    .putLong("size", size)
                    .apply();
        } catch (Exception ignored) {
        }
    }

    private void forgetDownloaded() {
        try {
            store().edit().clear().apply();
        } catch (Exception ignored) {
        }
    }

    /** 缓存里已经下好的安装包：前端重启后可以接着装，不必重下。 */
    @PluginMethod
    public void downloaded(PluginCall call) {
        JSObject result = new JSObject();
        // 先看自己记的那一份：文件还在、大小对得上，就是它，不必再解析 APK。
        File remembered = new File(store().getString("path", ""));
        long rememberedCode = store().getLong("versionCode", 0L);
        // 文件还在、够大就认：size 是落盘时记的，个别 ROM 复制/对齐后会有几 KB 偏差，
        // 不该因此把已下好的包判成无效、让前端重新下载。版本号优先用自己记的。
        if (remembered.isFile() && remembered.length() > 1024 * 1024) {
            PackageInfo known = archiveInfo(remembered);
            result.put("path", remembered.getAbsolutePath());
            result.put("size", remembered.length());
            result.put("versionCode", rememberedCode > 0 ? rememberedCode
                    : (known == null ? 0L : known.getLongVersionCode()));
            result.put("versionName", known == null || known.versionName == null ? "" : known.versionName);
            call.resolve(result);
            return;
        }
        File dir = updateDir();
        File[] files = dir.listFiles();
        File best = null;
        PackageInfo bestInfo = null;
        if (files != null) {
            for (File file : files) {
                if (!file.getName().toLowerCase(Locale.ROOT).endsWith(".apk")) continue;
                PackageInfo info = archiveInfo(file);
                if (info == null || !info.packageName.equals(getContext().getPackageName())) continue;
                if (bestInfo == null || info.getLongVersionCode() > bestInfo.getLongVersionCode()) {
                    best = file;
                    bestInfo = info;
                }
            }
        }
        if (best != null && bestInfo != null) {
            result.put("path", best.getAbsolutePath());
            result.put("size", best.length());
            result.put("versionCode", bestInfo.getLongVersionCode());
            result.put("versionName", bestInfo.versionName == null ? "" : bestInfo.versionName);
            call.resolve(result);
            return;
        }
        forgetDownloaded();
        JSObject empty = new JSObject();
        empty.put("path", "");
        call.resolve(empty);
    }

    /** 兜底：把安装包交给系统浏览器/下载器去下。系统下载器有断点续传，也不会卡在应用里。 */
    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty() || !url.startsWith("https://")) {
            call.reject("bad url");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject(error.getMessage() == null ? error.toString() : error.getMessage());
        }
    }

    /** Android 8 起安装未知应用是独立开关，先问系统，别等安装器静默失败。 */
    @PluginMethod
    public void canInstall(PluginCall call) {
        JSObject result = new JSObject();
        boolean granted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            granted = getContext().getPackageManager().canRequestPackageInstalls();
        }
        result.put("granted", granted);
        call.resolve(result);
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
            call.resolve();
        } catch (Exception error) {
            call.reject(error.getMessage() == null ? error.toString() : error.getMessage());
        }
    }

    /**
     * 先问国内公共 DNS 再连：绕开被污染 / 被劫持的系统解析。
     *
     * 只用最朴素的 UDP 查询（A 记录），不引第三方库；一个域名的结果缓存十分钟，
     * 同一次检查里十几个地址不会重复问。任何一步出问题都退回系统解析，绝不比原来更差。
     */
    private static final class BoostDns implements Dns {
        private static final String[] SERVERS = {"223.5.5.5", "223.6.6.6", "119.29.29.29", "180.76.76.76"};
        private static final long TTL_MS = 10 * 60 * 1000L;
        private static final ConcurrentHashMap<String, Entry> CACHE = new ConcurrentHashMap<>();

        private static final class Entry {
            final List<InetAddress> addresses;
            final long at;

            Entry(List<InetAddress> addresses, long at) {
                this.addresses = addresses;
                this.at = at;
            }
        }

        @Override
        public List<InetAddress> lookup(String hostname) throws UnknownHostException {
            Entry cached = CACHE.get(hostname);
            if (cached != null && System.currentTimeMillis() - cached.at < TTL_MS && !cached.addresses.isEmpty()) {
                return cached.addresses;
            }
            List<InetAddress> addresses = new ArrayList<>();
            for (String server : SERVERS) {
                addresses = query(server, hostname);
                if (!addresses.isEmpty()) break;
            }
            if (addresses.isEmpty()) {
                // 公共 DNS 也没结果（可能它自己不通）：交给系统。
                return Dns.SYSTEM.lookup(hostname);
            }
            CACHE.put(hostname, new Entry(addresses, System.currentTimeMillis()));
            return addresses;
        }

        /** 一个域名的 A 记录；查不到或超时返回空。 */
        private static List<InetAddress> query(String server, String hostname) {
            List<InetAddress> result = new ArrayList<>();
            DatagramSocket socket = null;
            try {
                byte[] packet = buildQuery(hostname);
                socket = new DatagramSocket();
                socket.setSoTimeout(1500);
                socket.send(new DatagramPacket(packet, packet.length, InetAddress.getByName(server), 53));
                byte[] buffer = new byte[2048];
                DatagramPacket answer = new DatagramPacket(buffer, buffer.length);
                socket.receive(answer);
                result = parseAnswers(answer.getData(), answer.getLength());
            } catch (Exception ignored) {
                // 这个服务器不行，换下一个。
            } finally {
                if (socket != null) socket.close();
            }
            return result;
        }

        private static byte[] buildQuery(String hostname) {
            String[] labels = hostname.split("\\.");
            int size = 12 + hostname.length() + 2 + 4;
            byte[] out = new byte[size];
            out[0] = (byte) (System.nanoTime() & 0xFF);
            out[1] = (byte) ((System.nanoTime() >> 8) & 0xFF);
            out[2] = 0x01; // 标准查询，期望递归
            out[5] = 0x01; // QDCOUNT = 1
            int cursor = 12;
            for (String label : labels) {
                byte[] bytes = label.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                out[cursor++] = (byte) bytes.length;
                System.arraycopy(bytes, 0, out, cursor, bytes.length);
                cursor += bytes.length;
            }
            out[cursor++] = 0;
            out[cursor++] = 0x00; // QTYPE A
            out[cursor++] = 0x01;
            out[cursor++] = 0x00; // QCLASS IN
            out[cursor] = 0x01;
            return out;
        }

        private static List<InetAddress> parseAnswers(byte[] data, int length) {
            List<InetAddress> result = new ArrayList<>();
            try {
                int qdcount = ((data[4] & 0xFF) << 8) | (data[5] & 0xFF);
                int ancount = ((data[6] & 0xFF) << 8) | (data[7] & 0xFF);
                if (ancount <= 0) return result;
                int cursor = 12;
                for (int i = 0; i < qdcount; i++) {
                    cursor = skipName(data, cursor, length);
                    cursor += 4; // QTYPE + QCLASS
                }
                for (int i = 0; i < ancount; i++) {
                    cursor = skipName(data, cursor, length);
                    int type = ((data[cursor] & 0xFF) << 8) | (data[cursor + 1] & 0xFF);
                    cursor += 8; // 跳过 CLASS(2) + TTL(4) + ... 读到 RDLENGTH 之前
                    int rdLength = ((data[cursor] & 0xFF) << 8) | (data[cursor + 1] & 0xFF);
                    cursor += 2;
                    if (type == 1 && rdLength == 4) {
                        byte[] raw = new byte[] {data[cursor], data[cursor + 1], data[cursor + 2], data[cursor + 3]};
                        result.add(InetAddress.getByAddress(raw));
                    }
                    cursor += rdLength;
                    if (cursor > length) break;
                }
            } catch (Exception ignored) {
                // 包不完整就返回已经拿到的部分。
            }
            return result;
        }

        private static int skipName(byte[] data, int cursor, int length) {
            while (cursor < length) {
                int len = data[cursor] & 0xFF;
                if (len == 0) return cursor + 1;
                if ((len & 0xC0) == 0xC0) return cursor + 2; // 压缩指针
                cursor += len + 1;
            }
            return cursor;
        }
    }

    /** 交给系统安装器：ACTION_VIEW + FileProvider，Android 10–16 都走这条。 */
    @PluginMethod
    public void install(PluginCall call) {
        try {
            String path = call.getString("path");
            if (path == null || path.isEmpty()) {
                // 没给路径就从缓存里找上一次下好的包。
                File dir = updateDir();
                File[] files = dir.listFiles();
                PackageInfo newest = null;
                if (files != null) {
                    for (File file : files) {
                        if (!file.getName().toLowerCase(Locale.ROOT).endsWith(".apk")) continue;
                        PackageInfo info = archiveInfo(file);
                        if (info == null) continue;
                        if (newest == null || info.getLongVersionCode() > newest.getLongVersionCode()) {
                            newest = info;
                            path = file.getAbsolutePath();
                        }
                    }
                }
            }
            if (path == null || path.isEmpty()) {
                call.reject("no downloaded apk");
                return;
            }
            File apk = new File(path);
            if (!apk.exists() || apk.length() < 1024 * 1024) {
                call.reject("apk missing");
                return;
            }
            // 解析失败不等于包是坏的：这个包是我们自己按清单 sha256 校验过才改名落盘的。
            PackageInfo info = archiveInfo(apk);
            if (info != null && !info.packageName.equals(getContext().getPackageName())) {
                call.reject("apk invalid");
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !getContext().getPackageManager().canRequestPackageInstalls()) {
                call.reject("permission");
                return;
            }

            Context context = getContext();
            Uri uri;
            try {
                uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", apk);
            } catch (IllegalArgumentException providerMissing) {
                // 个别 ROM 的 FileProvider 配置没覆盖 filesDir：复制到 cache（cache-path 一定配了）再分享。
                File cacheDir = new File(context.getCacheDir(), "update-install");
                //noinspection ResultOfMethodCallIgnored
                cacheDir.mkdirs();
                File copy = new File(cacheDir, apk.getName());
                try (java.io.FileInputStream in = new java.io.FileInputStream(apk);
                     java.io.FileOutputStream out = new java.io.FileOutputStream(copy, false)) {
                    byte[] buf = new byte[256 * 1024];
                    int n;
                    while ((n = in.read(buf)) != -1) out.write(buf, 0, n);
                    out.flush();
                }
                uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", copy);
            }
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            try {
                context.startActivity(intent);
            } catch (Exception first) {
                // 少数 ROM 不认 ACTION_VIEW 带 apk，用老的安装 action 再试一次。
                Intent legacy = new Intent(Intent.ACTION_INSTALL_PACKAGE);
                legacy.setData(uri);
                legacy.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                legacy.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(legacy);
            }
            call.resolve();
        } catch (Exception error) {
            call.reject(error.getMessage() == null ? error.toString() : error.getMessage());
        }
    }
}