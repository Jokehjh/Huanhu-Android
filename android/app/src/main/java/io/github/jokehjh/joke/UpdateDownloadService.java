package io.github.jokehjh.joke;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

/**
 * 应用内更新下载的前台保活服务。
 *
 * 下载本身仍在 {@link JokeUpdaterPlugin} 的工作线程里跑（单流、多镜像、缓存复用都不变），
 * 这里只负责在下载期间持有前台服务身份、WakeLock 和一条常驻进度通知：
 * 主人按 Home / 锁屏 / 切到别的 App 时，系统不会因为进程退到后台就冻结或杀掉下载线程。
 * 下载结束（成功、失败、取消）后由插件调用 {@link #stop(Context)} 收尾。
 *
 * 注意：这不是系统 DownloadManager，被手动划掉或系统强杀进程后仍可能中断；
 * 那种“杀进程也能下”的场景需要 DownloadManager，当前按主人选择用前台服务。
 */
public class UpdateDownloadService extends Service {

    private static final String CHANNEL_ID = "huanhu_update_download";
    private static final int NOTIFICATION_ID = 7301;
    private static final long WAKE_LOCK_TIMEOUT_MS = 60L * 60L * 1000L;

    private static volatile UpdateDownloadService instance;

    private NotificationManager notificationManager;
    private PowerManager.WakeLock wakeLock;
    private String fileName = "";
    private int lastPercent = -1;

    /** 下载开始：从插件线程启动前台服务。重复启动只更新文件名，不重建通知。 */
    public static void start(Context context, String name) {
        if (context == null) return;
        Context app = context.getApplicationContext();
        Intent intent = new Intent(app, UpdateDownloadService.class);
        intent.putExtra("fileName", name == null ? "" : name);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                app.startForegroundService(intent);
            } else {
                app.startService(intent);
            }
        } catch (Exception ignored) {
            // 个别 ROM 对后台启动前台服务有限制：退化为普通下载，不阻断更新流程。
        }
    }

    /** 下载进度：插件工作线程调用，按整数百分比刷新通知。 */
    public static void updateProgress(Context context, double progress, long written, long total) {
        UpdateDownloadService service = instance;
        if (service == null || context == null) return;
        service.postProgress(progress, written, total);
    }

    /** 下载结束：停止服务并释放 WakeLock。幂等，重复调用安全。 */
    public static void stop(Context context) {
        if (context == null) return;
        Context app = context.getApplicationContext();
        try {
            app.stopService(new Intent(app, UpdateDownloadService.class));
        } catch (Exception ignored) {
            // 服务本来就没起来，无需处理。
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        notificationManager = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        createChannel();
        PowerManager powerManager = (PowerManager) getSystemService(POWER_SERVICE);
        if (powerManager != null) {
            wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Huanhu:UpdateDownload");
            wakeLock.setReferenceCounted(false);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && intent.hasExtra("fileName")) {
            fileName = intent.getStringExtra("fileName");
            if (fileName == null) fileName = "";
        }
        // 必须在启动后 5 秒内进入前台，否则系统会抛 ForegroundServiceDidNotStartInTimeException。
        try {
            startForeground(NOTIFICATION_ID, buildNotification(0, 0L, 0L, true));
        } catch (Exception e) {
            // 个别 ROM 或通知权限异常时无法进入前台：停止自身避免系统超时崩溃。
            // 下载线程仍在插件中运行，只是失去保活与进度通知，不阻断更新。
            stopSelf();
            return START_NOT_STICKY;
        }
        if (wakeLock != null && !wakeLock.isHeld()) {
            try {
                wakeLock.acquire(WAKE_LOCK_TIMEOUT_MS);
            } catch (Exception ignored) {
                // WakeLock 拿不到不影响下载，只是锁屏后可能被降频。
            }
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        if (wakeLock != null && wakeLock.isHeld()) {
            try {
                wakeLock.release();
            } catch (Exception ignored) {
                // 释放失败无所谓，超时也会自动释放。
            }
        }
        instance = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void postProgress(double progress, long written, long total) {
        int percent = (int) Math.round(Math.max(0d, Math.min(1d, progress)) * 100d);
        if (percent == lastPercent && total > 0) return;
        lastPercent = percent;
        if (notificationManager != null) {
            notificationManager.notify(NOTIFICATION_ID, buildNotification(percent, written, total, total <= 0));
        }
    }

    private Notification buildNotification(int percent, long written, long total, boolean indeterminate) {
        String title = "正在下载幻湖更新";
        String text;
        if (indeterminate || total <= 0) {
            text = fileName.isEmpty() ? "请保持应用在前台附近" : fileName;
        } else {
            text = percent + "% · " + formatMb(written) + " / " + formatMb(total);
        }

        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.stat_sys_download)
                .setContentTitle(title)
                .setContentText(text)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setProgress(100, percent, indeterminate)
                .setPriority(NotificationCompat.PRIORITY_LOW);

        // 点通知回到 App，方便下载完成后直接安装。
        Intent launch = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (launch != null) {
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                flags |= PendingIntent.FLAG_IMMUTABLE;
            }
            PendingIntent pending = PendingIntent.getActivity(this, 0, launch, flags);
            builder.setContentIntent(pending);
        }
        return builder.build();
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || notificationManager == null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "应用更新下载",
                NotificationManager.IMPORTANCE_LOW
        );
        channel.setDescription("下载幻湖新版本时的常驻进度通知");
        channel.setShowBadge(false);
        notificationManager.createNotificationChannel(channel);
    }

    private static String formatMb(long bytes) {
        return String.format(java.util.Locale.US, "%.1fMB", bytes / 1048576.0d);
    }
}
