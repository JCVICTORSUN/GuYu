package com.jcvictor.guyu.collect;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;
import org.json.JSONObject;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import javax.net.ssl.HttpsURLConnection;

/** Only the foreground timer produces metric bodies. No generic web network bridge. */
final class SessionReporter {
    private static SessionTracker instance;
    final SessionTracker timing;
    SessionReporter(Context context) { timing=tracker(context.getApplicationContext()); }
    private static synchronized SessionTracker tracker(Context app) {
        if(instance!=null)return instance;
        final SharedPreferences local=app.getSharedPreferences("guyu_foreground_v1",Context.MODE_PRIVATE);
        ScheduledThreadPoolExecutor workers=new ScheduledThreadPoolExecutor(2);
        workers.setRemoveOnCancelPolicy(true);
        instance=new SessionTracker(new SessionTracker.Store(){
            public String read(){return local.getString("pending","");}
            public void write(String value){local.edit().putString("pending",value).apply();}
        },new SessionTracker.Clock(){
            public long uptimeMs(){return SystemClock.uptimeMillis();}
            public long wallMs(){return System.currentTimeMillis();}
        },SessionReporter::postMetric,workers);
        return instance;
    }
    JSONObject status() throws Exception {
        SessionTracker.Status s=timing.status();
        return new JSONObject().put("enabled",s.enabled).put("running",s.running).put("pending",s.pending)
            .put("elapsedMs",s.elapsedMs).put("lastMs",s.lastMs).put("sentAt",s.sentAt).put("sentMs",s.sentMs);
    }

    // Only SessionTracker can build the body. No URL, text, ledger, photo
    // or additional fields are accepted from the UI or the backup.
    private static boolean postMetric(String json) throws Exception {
        HttpsURLConnection c=(HttpsURLConnection)new URL("https://guyu.jcvictor.com/api/guyu/v1/metric").openConnection();
        try {
            byte[] bytes=json.getBytes(StandardCharsets.UTF_8);
            c.setUseCaches(false);c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(6500);c.setReadTimeout(6500);
            c.setRequestMethod("POST");c.setDoOutput(true);
            c.setRequestProperty("User-Agent","GuYu-Session");
            c.setRequestProperty("Content-Type","application/json; charset=utf-8");
            c.setFixedLengthStreamingMode(bytes.length);
            try(OutputStream out=c.getOutputStream()){out.write(bytes);}
            if(c.getResponseCode()!=200)return false;
            try(InputStream in=c.getInputStream();ByteArrayOutputStream b=new ByteArrayOutputStream()){
                byte[] buf=new byte[256]; int n;
                while((n=in.read(buf))!=-1){if(b.size()+n>1024)return false;b.write(buf,0,n);}
                return Boolean.TRUE.equals(new JSONObject(b.toString("UTF-8")).opt("ok"));
            }
        } finally {c.disconnect();}
    }
}
