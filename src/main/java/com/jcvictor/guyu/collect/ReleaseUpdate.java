package com.jcvictor.guyu.collect;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.database.Cursor;
import android.net.Uri;
import android.os.Environment;
import android.provider.Settings;
import java.io.*;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Locale;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Only called from the serialized updater executor, never from ledger IO.
 * Prefer DownloadManager, with a bounded HTTPS fallback if a job never starts.
 * The updater accepts no URL or file path
 * from WebView. Only a verified, private copy is shared with the installer.
 */
final class ReleaseUpdate {
    static final String BASE="https://guyu.jcvictor.com/releases/";
    static final String MIME="application/vnd.android.package-archive";
    static final int CODE=9;
    static final java.util.concurrent.ScheduledExecutorService IO=
        java.util.concurrent.Executors.newSingleThreadScheduledExecutor();
    private static final long WAIT_MS=6500;
    // Read and update this reference only on IO. The worker only writes its
    // private temporary file. It cannot publish or install anything.
    private static Transfer active;
    static final long INTERVAL=48L*60*60*1000;
    private static final int LIMIT=48*1024*1024;
    private final Activity activity;
    private final SharedPreferences prefs;
    private final DownloadManager downloads;
    private final File candidate;
    private final PackageManager packages;
    ReleaseUpdate(Activity a){
        activity=a;
        prefs=a.getSharedPreferences("guyu_updates",Context.MODE_PRIVATE);
        downloads=(DownloadManager)a.getSystemService(Context.DOWNLOAD_SERVICE);
        packages=a.getPackageManager();
        candidate=UpdateFile.archive(a);
    }
    static boolean due(long now,long when){
        return when<=0||when>now+300000||now-when>=INTERVAL;
    }
    private void save(SharedPreferences.Editor edit)throws IOException{
        Ledger.require(edit.commit(),"未能保存更新状态，请稍后再试");
    }
    private JSONObject settings()throws Exception{
        return new JSONObject().put("auto",prefs.getBoolean("auto",true))
            .put("checked",prefs.getLong("checked",0)).put("defer",prefs.getLong("defer",0));
    }
    private JSONObject options(JSONObject arg)throws Exception{
        SharedPreferences.Editor edit=prefs.edit();
        if(arg.has("auto"))edit.putBoolean("auto",arg.getBoolean("auto"));
        if(arg.has("defer"))edit.putLong("defer",System.currentTimeMillis());
        save(edit);
        return settings();
    }
    private long id(){return prefs.getLong("id",-1);}
    private static String filename(JSONObject r)throws Exception{
        return "Guyu-"+r.getString("version")+"-Android.apk";
    }
    static JSONObject parse(JSONObject data)throws Exception{
        JSONObject r=data.getJSONObject("android");
        String ver=r.getString("version"),hash=r.getString("sha256");
        long size=r.getLong("bytes"),code=r.getLong("code");
        Ledger.require(ver.matches("[0-9]{1,4}\\.[0-9]{1,4}\\.[0-9]{1,4}") &&
            hash.matches("[a-f0-9]{64}")&&size>0&&size<=LIMIT&&code>0&&code<=Integer.MAX_VALUE&&
            filename(r).equals(r.getString("file")),"版本清单不完整，请稍后重试");
        JSONArray notes=r.getJSONArray("notes");
        Ledger.require(notes.length()<=8,"更新说明过长");
        for(int i=0;i<notes.length();i++)Ledger.require(notes.getString(i).length()<=160,"更新说明过长");
        return new JSONObject().put("code",code).put("version",ver).put("sha256",hash)
            .put("file",filename(r)).put("bytes",size).put("notes",notes);
    }
    private JSONObject latest()throws Exception{
        HttpsURLConnection conn=(HttpsURLConnection)new URL(BASE+"latest.json").openConnection();
        conn.setConnectTimeout(8000);conn.setReadTimeout(10000);
        conn.setInstanceFollowRedirects(false);conn.setUseCaches(false);
        conn.setRequestProperty("Accept","application/json");
        conn.setRequestProperty("Cache-Control","no-cache, no-store");
        conn.setRequestProperty("User-Agent","Guyu-Android-Updater");
        try{
            Ledger.require(conn.getResponseCode()==200,"暂时无法获取版本，请稍后重试");
            try(InputStream in=conn.getInputStream()){
                return parse(new JSONObject(new String(Ledger.read(in,16384),StandardCharsets.UTF_8)));
            }
        }finally{conn.disconnect();}
    }
    private JSONObject readRelease()throws Exception{
        String data=prefs.getString("release","");
        return data.isEmpty()?null:parse(new JSONObject().put("android",new JSONObject(data)));
    }
    private JSONObject check(boolean manual)throws Exception{
        long now=System.currentTimeMillis();
        JSONObject existing=state();
        if(id()>=0)return existing;
        if(!manual&&(!prefs.getBoolean("auto",true)||!due(now,prefs.getLong("checked",0))
            ||!due(now,prefs.getLong("defer",0))))return existing;
        // Reserve a check slot even when offline. Manual checks always bypass it.
        save(prefs.edit().putLong("checked",now));
        final JSONObject r;
        try{r=latest();}
        catch(Exception e){return settings().put("phase","error").put("message","无法获取版本，请检查网络或稍后再试");}
        if(r.getInt("code")<CODE)return settings().put("phase","error").put("message","更新服务同步中，当前安装版本较新");
        save(prefs.edit().putString("release",r.toString()));
        return settings().put("phase",r.getInt("code")>CODE?"available":"current").put("release",r);
    }
    private JSONObject start()throws Exception{
        if(id()>=0)return state();
        JSONObject r=readRelease();
        Ledger.require(r!=null&&r.getInt("code")>CODE,"请先检查新版本");
        long submitted=0;
        try{
            DownloadManager.Request request=new DownloadManager.Request(Uri.parse(BASE+filename(r)))
                .setTitle("谷屿 "+r.getString("version")+" 更新")
                .setDescription("下载完成后回到谷屿确认安装")
                .setMimeType("application/octet-stream")
                .setAllowedOverRoaming(false)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
                .setDestinationInExternalFilesDir(activity,Environment.DIRECTORY_DOWNLOADS,
                    "guyu-"+r.getInt("code")+"-"+System.currentTimeMillis()+".bin");
            if(downloads!=null)submitted=downloads.enqueue(request);
        }catch(IllegalStateException | SecurityException | IllegalArgumentException unavailable){
            // A disabled system provider should not block a requested update.
        }
        final long job=Math.max(0,submitted);
        try{
            save(prefs.edit().putLong("id",job).putLong("started",System.currentTimeMillis())
                .putBoolean("direct",job==0).remove("verified").remove("defer"));
        }catch(Exception e){removeSystem(job);throw e;}
        if(job==0)return state();
        // If the user immediately switches apps, still check for a stuck
        // system queue once. This timer never starts an unrequested transfer.
        IO.schedule(()->{
            try{
                if(id()==job&&!prefs.getBoolean("direct",false)&&prefs.getLong("verified",-1)!=job)
                    fallbackIfStalled(job,r);
            }catch(Exception ignored){/* foreground polling also checks the queue */}
        },WAIT_MS+300,java.util.concurrent.TimeUnit.MILLISECONDS);
        return settings().put("phase","downloading").put("release",r).put("percent",0);
    }
    private void removeSystem(long job){
        if(job>0&&downloads!=null)try{downloads.remove(job);}catch(RuntimeException ignored){}
    }
    private boolean fallbackIfStalled(long job,JSONObject r)throws Exception{
        if(job<=0||downloads==null||prefs.getBoolean("direct",false))return false;
        long age=System.currentTimeMillis()-prefs.getLong("started",0);
        if(age>=0&&age<WAIT_MS)return false;
        try(Cursor c=downloads.query(new DownloadManager.Query().setFilterById(job))){
            if(c==null||!c.moveToFirst()||
               c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS))!=DownloadManager.STATUS_PENDING||
               c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR))>0)return false;
        }
        // Some Android networks allow HTTPS to the release server but cannot
        // reach the system validation probe. Never replace a running, paused,
        // cancelled or partially downloaded job.
        save(prefs.edit().putBoolean("direct",true));
        removeSystem(job);
        ensureWorker(job,r);
        return true;
    }
    private void eraseParts(){
        File dir=new File(activity.getCacheDir(),"guyu-release");
        File[] entries=dir.listFiles();
        if(entries!=null)for(File file:entries)
            if(file.isFile()&&file.getName().startsWith("transfer-")&&file.getName().endsWith(".apk"))file.delete();
    }
    private void ensureWorker(long job,JSONObject r)throws Exception{
        if(active!=null&&active.id==job)return;
        if(active!=null){active.cancel();active=null;}
        eraseParts();
        File dir=new File(activity.getCacheDir(),"guyu-release");
        Ledger.require(dir.isDirectory()||dir.mkdirs(),"没有可用的更新缓存目录");
        Transfer next=new Transfer(job,r.getInt("bytes"),filename(r),File.createTempFile("transfer-",".apk",dir));
        active=next;
        Thread worker=new Thread(next,"Guyu-Release");
        worker.start();
    }
    private JSONObject direct(JSONObject s,JSONObject r,long job)throws Exception{
        ensureWorker(job,r);
        Transfer t=active;
        if(!t.finished)return s.put("phase","downloading").put("percent",Math.min(99,100L*t.received/t.size));
        Ledger.require(t.complete,"下载中断");
        verifyArchive(activity,t.file,r);
        Ledger.require(t.file.renameTo(candidate),"无法暂存更新");
        active=null;
        save(prefs.edit().putLong("verified",job));
        return s.put("phase","ready");
    }
    private static final class Transfer implements Runnable{
        final long id;
        final int size;
        final String name;
        final File file;
        volatile int received;
        volatile boolean cancelled,finished;
        boolean complete;
        volatile HttpsURLConnection connection;
        Transfer(long id,int size,String name,File file){
            this.id=id;this.size=size;this.name=name;this.file=file;
        }
        void cancel(){
            cancelled=true;
            HttpsURLConnection c=connection;
            if(c!=null)try{c.disconnect();}catch(RuntimeException ignored){}
            file.delete();
        }
        @Override public void run(){
            HttpsURLConnection c=null;
            try{
                if(cancelled)return;
                c=(HttpsURLConnection)new URL(BASE+name).openConnection();
                connection=c;
                c.setConnectTimeout(8000);c.setReadTimeout(15000);
                c.setInstanceFollowRedirects(false);c.setUseCaches(false);
                c.setRequestProperty("Accept-Encoding","identity");
                c.setRequestProperty("User-Agent","Guyu-Android-Updater");
                if(cancelled||c.getResponseCode()!=200)return;
                long length=c.getContentLengthLong();
                if(cancelled||size<=0||size>LIMIT||(length>=0&&length!=size))return;
                try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(file)){
                    int n;
                    byte[] buf=new byte[32768];
                    while(!cancelled&&(n=in.read(buf))!=-1){
                        if(cancelled||received+n>size)return;
                        out.write(buf,0,n);
                        received+=n;
                    }
                    if(cancelled||received!=size)return;
                    out.getFD().sync();
                }
                complete=true;
            }catch(IOException | RuntimeException interrupted){complete=false;}
            finally{
                connection=null;
                if(c!=null)try{c.disconnect();}catch(RuntimeException ignored){}
                if(cancelled||!complete)file.delete();
                finished=true;
            }
        }
    }
    private void removeDownload()throws Exception{
        long job=id();
        if(active!=null){active.cancel();active=null;}
        eraseParts();
        if(!prefs.getBoolean("direct",false))removeSystem(job);
        if(candidate.exists())candidate.delete();
        save(prefs.edit().remove("id").remove("verified").remove("started").remove("direct"));
    }
    void withdraw()throws Exception{
        removeDownload();save(prefs.edit().remove("release").remove("checked").remove("defer"));
    }
    private JSONObject cancel()throws Exception{
        removeDownload();save(prefs.edit().putLong("defer",System.currentTimeMillis()));return state();
    }
    static void verifyArchive(Context ctx,File apk,JSONObject r)throws Exception{
        int size=r.getInt("bytes");
        Ledger.require(size>0&&size<=LIMIT&&apk.length()==size,"安装包大小不符");
        java.security.MessageDigest hash=java.security.MessageDigest.getInstance("SHA-256");
        try(InputStream in=new FileInputStream(apk)){
            byte[] block=new byte[32768];int total=0,n;
            while((n=in.read(block))!=-1){
                total+=n;Ledger.require(total<=size,"安装包大小不符");hash.update(block,0,n);
            }
            Ledger.require(total==size,"安装包下载不完整");
        }
        StringBuilder hex=new StringBuilder();
        for(byte c:hash.digest())hex.append(String.format(Locale.US,"%02x",c&255));
        Ledger.require(hex.toString().equals(r.getString("sha256")),"文件校验未通过");
        PackageManager pm=ctx.getPackageManager();
        PackageInfo now=pm.getPackageInfo(ctx.getPackageName(),PackageManager.GET_SIGNING_CERTIFICATES);
        PackageInfo next=pm.getPackageArchiveInfo(apk.getAbsolutePath(),PackageManager.GET_SIGNING_CERTIFICATES);
        Ledger.require(next!=null&&ctx.getPackageName().equals(next.packageName)&&
            next.getLongVersionCode()==r.getLong("code")&&next.getLongVersionCode()>now.getLongVersionCode()&&
            r.getString("version").equals(next.versionName),"安装包版本或包名不匹配");
        Signature[] original=now.signingInfo.getApkContentsSigners(),updated=next.signingInfo.getApkContentsSigners();
        Ledger.require(original.length==1&&Arrays.equals(original,updated),"安装包签名与当前版本不一致");
    }
    private void stage(JSONObject r,long job)throws Exception{
        int size=r.getInt("bytes");
        try(InputStream in=new android.os.ParcelFileDescriptor.AutoCloseInputStream(downloads.openDownloadedFile(job));
            FileOutputStream out=new FileOutputStream(candidate)){
            int n,total=0;
            byte[] buf=new byte[32768];
            while((n=in.read(buf))!=-1){
                total+=n;Ledger.require(total<=size,"文件大小与版本清单不符");out.write(buf,0,n);
            }
            Ledger.require(total==size,"文件下载不完整");
            out.getFD().sync();
        }
        verifyArchive(activity,candidate,r);
        save(prefs.edit().putLong("verified",job));
    }
    private JSONObject state()throws Exception{
        JSONObject s=settings();
        long job=id();
        JSONObject r=readRelease();
        if(r==null||r.getInt("code")<=CODE){
            if(job>=0)removeDownload();
            return s.put("phase",r==null?"idle":"current");
        }
        s.put("release",r);
        if(job<0)return s.put("phase","available");
        try{
            if(prefs.getLong("verified",-1)==job&&candidate.length()==r.getLong("bytes"))
                return s.put("phase","ready");
            if(prefs.getBoolean("direct",false))return direct(s,r,job);
            try(Cursor c=downloads.query(new DownloadManager.Query().setFilterById(job))){
                Ledger.require(c!=null&&c.moveToFirst(),"下载已取消");
                long n=c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR));
                int status=c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
                Ledger.require(n<=r.getLong("bytes")&&status!=DownloadManager.STATUS_FAILED,"下载失败，请重试");
                if(status==DownloadManager.STATUS_PENDING&&n==0&&fallbackIfStalled(job,r))
                    return direct(s,r,job);
                if(status!=DownloadManager.STATUS_SUCCESSFUL)
                    return s.put("phase","downloading").put("percent",Math.max(0,Math.min(99,100L*n/r.getLong("bytes"))));
            }
            stage(r,job);
            return s.put("phase","ready");
        }catch(Exception bad){
            removeDownload();
            return s.put("phase","error").put("message","下载中断或安装包未通过校验，请重新检查更新");
        }
    }
    private JSONObject install()throws Exception{
        JSONObject s=state();
        if(!"ready".equals(s.getString("phase")))return s;
        try{verifyArchive(activity,candidate,s.getJSONObject("release"));}
        catch(Exception bad){
            removeDownload();return s.put("phase","error").put("message","安装包未通过校验，请重新下载");
        }
        Intent intent;
        if(!packages.canRequestPackageInstalls()){
            intent=new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+activity.getPackageName()));
            s.put("permission",true);
        }else {
            intent=new Intent(Intent.ACTION_VIEW).setDataAndType(UpdateFile.uri(activity),MIME)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            s.put("phase","launching");
        }
        // Launch only while the user is still in the foreground. Never launch
        // an installer from an OS download completion callback or after a pause.
        java.util.concurrent.FutureTask<Boolean> launch=new java.util.concurrent.FutureTask<>(()->{
            if(activity.isFinishing()||activity.isDestroyed()||!activity.hasWindowFocus())return false;
            activity.startActivity(intent);return true;
        });
        activity.runOnUiThread(launch);
        try{
            Ledger.require(launch.get(8,java.util.concurrent.TimeUnit.SECONDS),"请回到谷屿后再确认安装");
        }finally{launch.cancel(false);}
        return s;
    }
    JSONObject handle(String op,JSONObject args)throws Exception{
        switch(op){
            case "updatePrefs":return options(args);
            case "updateState":return state();
            case "updateCheck":return check(args.optBoolean("manual",false));
            case "updateDownload":return start();
            case "updateCancel":return cancel();
            case "updateInstall":return install();
            default:throw new IOException("不支持此操作");
        }
    }
}

