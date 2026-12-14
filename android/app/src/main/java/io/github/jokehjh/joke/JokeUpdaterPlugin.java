package io.github.jokehjh.joke;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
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
import java.io.RandomAccessFile;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.atomic.AtomicLong;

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
    private static final int CONNECT_TIMEOUT_MS = 20_000;
    private static final int READ_TIMEOUT_MS = 60_000;

    private volatile boolean cancelled = false;
    private volatile HttpURLConnection activeConnection = null;
    /** 分段下载时每一段各自的连接，stop() 要一起断开。 */
    private volatile List<HttpURLConnection> activeConnections = null;

    private File updateDir() {
        File dir = new File(getContext().getCacheDir(), DIR_NAME);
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
     * 下载：多连接分段 + 镜像回退。
     *
     * 单一 HttpURLConnection 在 GitHub Pages 上通常只跑到 100–300 KB/s，17 MB 的包要等一两分钟。
     * 这里把文件切成 4 段并行取（服务端支持 Range 时），同一份带宽能多用几倍；清单里给了
     * 备用地址（`urls`）时，前一个源失败或太慢就换下一个，进度从已下好的位置接着走。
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
        int lanes = call.getInt("lanes", 4);
        lanes = Math.max(1, Math.min(6, lanes));
        String expectedSha = call.getString("sha256");
        cancelled = false;
        final int laneCount = lanes;
        final String sha = expectedSha == null ? "" : expectedSha.trim().toLowerCase(Locale.ROOT);
        new Thread(() -> runDownload(candidates, fileName, laneCount, sha, call), "joke-updater-download").start();
    }

    private void runDownload(List<String> candidates, String fileName, int lanes, String expectedSha, PluginCall call) {
        File target = new File(updateDir(), fileName);
        File temp = new File(target.getPath() + ".part");
        Exception failure = null;
        // 先用一小段量一下每个地址的速度，快的先下：主站慢的时候不用干等。
        List<String> ordered = orderBySpeed(candidates);
        // 两轮：第一轮把最快的几个源拼成分段下载（并发、跨源）；第二轮一个源一条流下到底。
        // 有的反代对 Range 请求回整包（200），拼段会把字节写到错的位置，校验会失败——
        // 那一轮失败后自动退到单流，不会因为一个不守规矩的源就整次更新失败。
        for (int phase = 0; phase < 2; phase++) {
            for (int index = 0; index < ordered.size(); index++) {
                if (cancelled) {
                    call.reject("cancelled");
                    return;
                }
                String candidate = ordered.get(index);
                List<String> sources = new ArrayList<>();
                sources.add(candidate);
                if (phase == 0) {
                    for (String other : ordered) {
                        if (!other.equals(candidate)) sources.add(other);
                    }
                }
                try {
                    long written = downloadOnce(sources, temp, phase == 0 ? lanes : 1);
                    if (cancelled) throw new IllegalStateException("cancelled");
                    PackageInfo info = archiveInfo(temp);
                    if (info == null) throw new IllegalStateException("not an apk");
                    if (!info.packageName.equals(getContext().getPackageName())) {
                        throw new IllegalStateException("package mismatch " + info.packageName);
                    }
                    // 清单里带着 sha256：对不上就说明中间被换过包（或下坏了），不交给安装器。
                    if (!expectedSha.isEmpty() && !expectedSha.equals(sha256(temp))) {
                        throw new IllegalStateException("checksum mismatch");
                    }
                    //noinspection ResultOfMethodCallIgnored
                    if (target.exists()) target.delete();
                    if (!temp.renameTo(target)) throw new IllegalStateException("rename failed");
                    emitProgress(1.0, written, written);
                    JSObject result = new JSObject();
                    result.put("path", target.getAbsolutePath());
                    result.put("size", written);
                    result.put("versionCode", info.getLongVersionCode());
                    result.put("versionName", info.versionName == null ? "" : info.versionName);
                    result.put("source", candidate);
                    call.resolve(result);
                    return;
                } catch (Exception error) {
                    failure = error;
                    //noinspection ResultOfMethodCallIgnored
                    if (temp.exists()) temp.delete();
                }
            }
        }
        call.reject(failure == null ? "cancelled" : (failure.getMessage() == null ? failure.toString() : failure.getMessage()));
    }

    /** 先用一个 HEAD 试出长度与 Range 支持，再决定分段还是单流。 */
    private long downloadOnce(List<String> sources, File temp, int lanes) throws Exception {
        String url = sources.get(0);
        long total = -1;
        boolean ranged = false;
        HttpURLConnection probe = open(url);
        activeConnection = probe;
        try {
            String length = probe.getHeaderField("Content-Length");
            if (length != null) {
                try {
                    total = Long.parseLong(length.trim());
                } catch (NumberFormatException ignored) {
                    total = -1;
                }
            }
            ranged = "bytes".equalsIgnoreCase(probe.getHeaderField("Accept-Ranges"));
        } finally {
            probe.disconnect();
            activeConnection = null;
        }
        if (total > 2L * 1024 * 1024 && lanes > 1 && (ranged || supportsRange(url))) {
            return downloadLanes(sources, temp, total, lanes);
        }
        return downloadStream(url, temp, total);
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

    /** 一条流下到底（服务端不支持 Range 时的兜底）。 */
    private long downloadStream(String url, File temp, long expected) throws Exception {
        HttpURLConnection connection = open(url);
        activeConnection = connection;
        long written = 0;
        long lastEmitAt = 0L;
        try (InputStream in = connection.getInputStream();
             FileOutputStream out = new FileOutputStream(temp, false)) {
            byte[] buffer = new byte[128 * 1024];
            int read;
            while ((read = in.read(buffer)) != -1) {
                if (cancelled) throw new IllegalStateException("cancelled");
                out.write(buffer, 0, read);
                written += read;
                long now = System.currentTimeMillis();
                if (now - lastEmitAt > 100) {
                    lastEmitAt = now;
                    emitProgress(expected > 0 ? Math.min(0.999, (double) written / expected) : 0.0, written, expected);
                }
            }
            out.flush();
        } finally {
            connection.disconnect();
            activeConnection = null;
        }
        if (expected > 0 && written != expected) throw new IllegalStateException("incomplete download " + written + "/" + expected);
        return written;
    }

    /**
     * 分成 lanes 段并行取，各写各的区间，进度按总字节汇总。
     *
     * 关键点：不同的段走不同的源（前两个最快的镜像交替分），这样总带宽是几个源加起来，
     * 而不是把一份带宽切成几段。某一段的源断了就换下一个源接着下这一段。
     */
    private long downloadLanes(List<String> sources, File temp, long total, int lanes) throws Exception {
        try (RandomAccessFile raf = new RandomAccessFile(temp, "rw")) {
            raf.setLength(total);
        }
        final AtomicLong written = new AtomicLong(0L);
        final long part = total / lanes;
        int usable = Math.max(1, Math.min(sources.size(), 2));
        ExecutorService pool = Executors.newFixedThreadPool(lanes);
        List<Future<?>> futures = new ArrayList<>();
        List<HttpURLConnection> registry = Collections.synchronizedList(new ArrayList<>());
        activeConnections = registry;
        for (int lane = 0; lane < lanes; lane++) {
            final long from = lane * part;
            final long to = lane == lanes - 1 ? total - 1 : from + part - 1;
            // 这一段先走第 lane%usable 个源，剩下的源按顺序当后备。
            final List<String> laneSources = new ArrayList<>();
            for (int step = 0; step < sources.size(); step++) {
                laneSources.add(sources.get((lane + step) % sources.size()));
            }
            if (laneSources.size() > usable) {
                laneSources.subList(usable, laneSources.size()).clear();
            }
            futures.add(pool.submit(() -> {
                downloadRange(laneSources, temp, from, to, written, registry);
                return null;
            }));
        }
        long lastEmitAt = 0L;
        try {
            while (true) {
                boolean allDone = true;
                for (Future<?> future : futures) {
                    if (!future.isDone()) {
                        allDone = false;
                        break;
                    }
                }
                long now = System.currentTimeMillis();
                if (now - lastEmitAt > 120) {
                    lastEmitAt = now;
                    long done = written.get();
                    emitProgress(Math.min(0.999, (double) done / total), done, total);
                }
                if (allDone) break;
                Thread.sleep(80);
            }
            for (Future<?> future : futures) future.get();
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
        if (written.get() != total) throw new IllegalStateException("incomplete download " + written.get() + "/" + total);
        return written.get();
    }

    private void downloadRange(List<String> urls, File temp, long from, long to, AtomicLong written, List<HttpURLConnection> registry) throws Exception {
        Exception last = null;
        for (String url : urls) {
            long cursor = from;
            for (int attempt = 0; attempt < 2 && cursor <= to; attempt++) {
                if (cancelled) throw new IllegalStateException("cancelled");
                HttpURLConnection connection = null;
                try {
                    connection = open(url, cursor, to);
                    registry.add(connection);
                    int code = connection.getResponseCode();
                    // 只认 206：有的反代对 Range 请求回 200 加整包，那样从 from 开始顺序读会写到错的位置，
                    // 拼出来的包是坏的（校验必失败）。这种源直接换下一个。
                    if (code != 206) throw new IllegalStateException("http " + code);
                    try (RandomAccessFile partFile = new RandomAccessFile(temp, "rw");
                         InputStream in = connection.getInputStream()) {
                        partFile.seek(cursor);
                        byte[] buffer = new byte[128 * 1024];
                        while (cursor <= to) {
                            if (cancelled) throw new IllegalStateException("cancelled");
                            int read = in.read(buffer, 0, (int) Math.min(buffer.length, to - cursor + 1));
                            if (read == -1) throw new IllegalStateException("short read");
                            partFile.write(buffer, 0, read);
                            cursor += read;
                            written.addAndGet(read);
                        }
                    }
                    return;
                } catch (Exception error) {
                    last = error;
                    if (cancelled) throw error;
                } finally {
                    if (connection != null) {
                        registry.remove(connection);
                        connection.disconnect();
                    }
                }
            }
            // 这个源这一段没下完，换下一个源从断点接着下。
        }
        throw (last != null ? last : new IllegalStateException("range failed"));
    }

    /**
     * 按速度从快到慢排序。
     *
     * 以前是一个地址一个地址地量，三四个源光测速就要十几秒；现在所有源同时开测，
     * 4 秒内谁先量出来谁算数，量不出来的排最后（仍然会试）。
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
        long deadline = System.currentTimeMillis() + 4500;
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
            connection = open(url, 0, 256 * 1024 - 1);
            long started = System.currentTimeMillis();
            long got = 0;
            long deadline = started + 2200;
            try (InputStream in = connection.getInputStream()) {
                byte[] buffer = new byte[32 * 1024];
                while (got < 256 * 1024 && System.currentTimeMillis() < deadline) {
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

    private void emitProgress(double progress, long written, long total) {
        JSObject payload = new JSObject();
        payload.put("progress", progress);
        payload.put("written", written);
        payload.put("total", total);
        notifyListeners("downloadProgress", payload);
    }

    @PluginMethod
    public void stop(PluginCall call) {
        cancelled = true;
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
        call.resolve();
    }

    /** 缓存里已经下好的安装包：前端重启后可以接着装，不必重下。 */
    @PluginMethod
    public void downloaded(PluginCall call) {
        JSObject result = new JSObject();
        File dir = updateDir();
        File[] files = dir.listFiles();
        if (files != null) {
            for (File file : files) {
                if (!file.getName().toLowerCase(Locale.ROOT).endsWith(".apk")) continue;
                PackageInfo info = archiveInfo(file);
                if (info == null || !info.packageName.equals(getContext().getPackageName())) continue;
                result.put("path", file.getAbsolutePath());
                result.put("size", file.length());
                result.put("versionCode", info.getLongVersionCode());
                result.put("versionName", info.versionName == null ? "" : info.versionName);
                call.resolve(result);
                return;
            }
        }
        JSObject empty = new JSObject();
        empty.put("path", "");
        call.resolve(empty);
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

    /** 交给系统安装器：ACTION_VIEW + FileProvider，Android 10–16 都走这条。 */
    @PluginMethod
    public void install(PluginCall call) {
        try {
            String path = call.getString("path");
            if (path == null || path.isEmpty()) {
                // 没给路径就从缓存里找上一次下好的包。
                File dir = updateDir();
                File[] files = dir.listFiles();
                if (files != null) {
                    for (File file : files) {
                        if (file.getName().toLowerCase(Locale.ROOT).endsWith(".apk")) {
                            path = file.getAbsolutePath();
                            break;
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
            PackageInfo info = archiveInfo(apk);
            if (info == null || !info.packageName.equals(getContext().getPackageName())) {
                call.reject("apk invalid");
                return;
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                    && !getContext().getPackageManager().canRequestPackageInstalls()) {
                call.reject("permission");
                return;
            }

            Context context = getContext();
            Uri uri = FileProvider.getUriForFile(context, context.getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, "application/vnd.android.package-archive");
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
            call.resolve();
        } catch (Exception error) {
            call.reject(error.getMessage() == null ? error.toString() : error.getMessage());
        }
    }
}