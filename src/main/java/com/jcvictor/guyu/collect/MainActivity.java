package com.jcvictor.guyu.collect;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.content.ActivityNotFoundException;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.*;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends Activity {
    static final String HOST="appassets.androidplatform.net";
    private static final String HOME="https://"+HOST+"/ui/index.html";
    private static final int PICK=10, EXPORT=11, RESTORE=12, CSV=13;
    private static final ExecutorService IO=Executors.newSingleThreadExecutor();
    private volatile Ledger ledger;
    private static final int PRIVACY_VERSION=2;
    private static final ExecutorService UPDATE_IO=ReleaseUpdate.IO;
    private ReleaseUpdate updater;
    private Support support;
    private WebView web;
    private int requestId=-1;
    private volatile boolean uiReady;
    private boolean resumed;
    private SessionReporter sessions;
    private JSONObject recoveredDraft;
    private volatile String shortcut="";
    private String csv;
    private volatile boolean closed=false;
    private SharedPreferences settings;
    private boolean buttonNavigation;

    private final class SafeFrame extends FrameLayout {
        private int barHeight;
        private final Paint paint=new Paint();
        SafeFrame() {
            super(MainActivity.this);
            setBackgroundColor(Color.rgb(226,246,255));
            setWillNotDraw(false);
            paint.setColor(Color.rgb(49,79,104));
        }
        void navHeight(int pixels) {
            if(barHeight!=pixels) { barHeight=pixels; invalidate(); }
        }
        @Override protected void onDraw(Canvas canvas) {
            super.onDraw(canvas);
            if(barHeight>0)canvas.drawRect(0,getHeight()-barHeight,getWidth(),getHeight(),paint);
        }
    }
    private void syncSystemBars(){
        if(Build.VERSION.SDK_INT<30)return;
        WindowInsetsController bars=getWindow().getInsetsController();
        int lightStatus=WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS;
        int lightNav=WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
        if(bars!=null)bars.setSystemBarsAppearance(buttonNavigation?lightStatus:lightStatus|lightNav,lightStatus|lightNav);
    }

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        settings=getSharedPreferences("guyu",MODE_PRIVATE);
        updater=new ReleaseUpdate(this);
        support=new Support(settings,PRIVACY_VERSION);
        sessions=new SessionReporter(this);
        if(saved==null)shortcut=launchAction(getIntent());
        SafeFrame frame=new SafeFrame();
        try { web=new WebView(this); }
        catch(RuntimeException ex) { fatal("请启用或更新手机的 Android 系统 WebView 组件后重试。"); return; }
        web.setBackgroundColor(Color.TRANSPARENT);
        frame.addView(web,new FrameLayout.LayoutParams(-1,-1));
        setContentView(frame);
        Window w=getWindow();
        if(Build.VERSION.SDK_INT>=30) {
            w.setDecorFitsSystemWindows(false);
            w.setNavigationBarContrastEnforced(false);
            w.setNavigationBarColor(Color.TRANSPARENT);
            syncSystemBars();
            frame.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets edges=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                int nav=insets.getInsets(WindowInsets.Type.navigationBars()).bottom;
                boolean buttons=nav>getResources().getDisplayMetrics().density*32;
                if(buttonNavigation!=buttons){buttonNavigation=buttons;syncSystemBars();}
                frame.navHeight(buttons?nav:0);
                v.setPadding(edges.left,edges.top,edges.right,edges.bottom);
                return WindowInsets.CONSUMED;
            });
            frame.requestApplyInsets();
        }
        if(Build.VERSION.SDK_INT>=33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT,this::goBack);
        }
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setDomStorageEnabled(false);
        s.setBlockNetworkLoads(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setCacheMode(WebSettings.LOAD_NO_CACHE);
        s.setSupportMultipleWindows(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);
        s.setGeolocationEnabled(false);
        s.setTextZoom(100);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setWebViewClient(new Assets());
        web.addJavascriptInterface(new Bridge(),"GuziNative");
        web.loadUrl(HOME);
    }
    private String launchAction(Intent i) {
        if(i==null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY)!=0)return "";
        if("com.jcvictor.guyu.collect.NEW".equals(i.getAction()))return "new";
        if("com.jcvictor.guyu.collect.WAITING".equals(i.getAction()))return "waiting";
        return "";
    }
    private void deliverShortcut(){
        if(!uiReady||shortcut.isEmpty()||web==null||closed)return;
        web.evaluateJavascript("window.guyuShortcut("+JSONObject.quote(shortcut)+")",null);
        shortcut="";
    }
    @Override protected void onNewIntent(Intent intent){
        super.onNewIntent(intent);
        shortcut=launchAction(intent);deliverShortcut();
    }
    // A translucent picker can recreate this activity and initialize its page
    // before returning the chosen URIs. Deliver the updated draft in either order.
    private void deliverRecovered(){
        if(!uiReady||web==null||closed||recoveredDraft==null)return;
        web.evaluateJavascript("window.guyuRecovered("+recoveredDraft.toString()+")",null);
        recoveredDraft=null;
    }
    @Override public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if(hasFocus) {
            syncSystemBars();
            if(web!=null&&!closed)web.evaluateJavascript(
                "window.guyuMotion && window.guyuMotion("+android.animation.ValueAnimator.areAnimatorsEnabled()+")",null);
        }
    }
    private void fatal(String message) {
        new AlertDialog.Builder(this).setTitle("谷屿").setMessage(message).setCancelable(false)
            .setPositiveButton("关闭",(d,v)->finish()).show();
    }
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed(){ goBack(); }
    private void goBack() {
        if(web==null){finish();return;}
        web.evaluateJavascript("typeof window.guyuBack==='function' && window.guyuBack()",value->{
            if(!"true".equals(value) && !closed) moveTaskToBack(true);
        });
    }
    private void startTiming(){
        if(resumed&&uiReady&&!closed&&accepted()&&settings.getBoolean("guided",false))
            sessions.timing.start();
    }
    @Override protected void onResume(){
        super.onResume();
        resumed=true;startTiming();
        if(web!=null&&uiReady&&!closed)web.evaluateJavascript("window.guyuForeground && window.guyuForeground();window.guyuSupportResume && window.guyuSupportResume()",null);
    }
    @Override protected void onPause() {
        resumed=false;
        sessions.timing.stop();
        if(web!=null)web.evaluateJavascript("window.flushDraft && window.flushDraft()",null);
        super.onPause();
    }
    @Override protected void onDestroy() {
        if(resumed)sessions.timing.stop();
        resumed=false;
        closed=true;
        if(web!=null) {
            web.removeJavascriptInterface("GuziNative");
            web.stopLoading();
            web.destroy();
            web=null;
        }
        super.onDestroy();
    }
    private final class Assets extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req) { return true; }
        private WebResourceResponse deny() {
            return new WebResourceResponse("text/plain","utf-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));
        }
        @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest request) {
            Uri u=request.getUrl();
            if(!"https".equals(u.getScheme())||!HOST.equals(u.getHost())||u.getUserInfo()!=null
                ||(u.getPort()!=-1 && u.getPort()!=443)||!"GET".equals(request.getMethod()))return deny();
            String path=u.getPath();
            if(path==null)return deny();
            try {
                String mime=null;
                InputStream body;
                if(path.matches("/[pt]/[a-f0-9]{64}\\.webp")) {
                    mime="image/webp";
                    if(ledger==null || !accepted()) return deny();
                    body=ledger.photo(path.substring(3,67),path.charAt(1)=='t');
                } else if(path.matches("/ui/[a-z0-9_-]+\\.(js|css|html|svg|webp|txt|woff2)")) {
                    String ext=path.substring(path.lastIndexOf('.')+1);
                    switch(ext) {
                        case "js": mime="application/javascript"; break;
                        case "css": mime="text/css"; break;
                        case "html": mime="text/html"; break;
                        case "svg": mime="image/svg+xml"; break;
                        case "webp": mime="image/webp"; break;
                        case "woff2": mime="font/woff2"; break;
                        default: mime="text/plain";
                    }
                    body=MainActivity.this.getAssets().open(path.substring(1));
                } else return deny();
                Map<String,String> headers=new HashMap<>();
                headers.put("Cache-Control","no-store");
                headers.put("X-Content-Type-Options","nosniff");
                return new WebResourceResponse(mime,mime.startsWith("image/")||mime.startsWith("font/")?null:"utf-8",200,"OK",headers,body);
            } catch(Exception e){return deny();}
        }
        @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail) {
            if(view.getParent() instanceof FrameLayout) ((FrameLayout)view.getParent()).removeView(view);
            view.destroy();web=null;
            if(!closed && !isFinishing()) {
                if(detail.didCrash()) fatal("系统 WebView 意外停止，已保存的记录仍在本机。请重新打开谷屿。");
                else recreate();
            }
            return true;
        }
        @Override public void onReceivedError(WebView v,WebResourceRequest req,WebResourceError e) {
            if(req.isForMainFrame()&&!closed) fatal("页面未能加载，请重启应用或更新系统 WebView。");
        }
    }

    private void reply(int id,Object response,String error) {
        if(closed)return;
        String js="window.guyuReply("+id+","+
            (error==null?"null":JSONObject.quote(error))+","+
            (response==null?"null":response.toString())+")";
        runOnUiThread(()->{ if(!closed && web!=null) web.evaluateJavascript(js,null); });
    }
    private void error(int id,Exception e,String fallback) {
        String msg=e.getMessage();
        // Keep file names, URIs and provider-specific exceptions off screen.
        if(!(e instanceof IOException)||msg==null||!msg.matches("^[\\u4e00-\\u9fa5，。a-zA-Z0-9 ]{2,60}$")) msg=fallback;
        reply(id,null,msg);
    }
    private boolean accepted() {
        return settings.getInt("privacy",0)==PRIVACY_VERSION;
    }
    private JSONObject withPreferences(JSONObject obj) throws Exception {
        return obj.put("layout",settings.getString("layout","grid")).put("hidden",settings.getBoolean("hidden",false))
            .put("lastBackup",settings.getString("lastBackup",""))
            .put("nickname",settings.getString("nickname",""))
            .put("guided",settings.getBoolean("guided",false));
    }
    private final class Bridge {
        @JavascriptInterface public void request(int id,String op,String json) {
            if(closed || id<1 || op==null || json==null) return;
            IO.execute(()->{
                try {
                    JSONObject args=new JSONObject(json);
                    JSONObject result=new JSONObject();
                    if("access".equals(op)) {
                        result.put("animations",android.animation.ValueAnimator.areAnimatorsEnabled());
                        reply(id,result.put("accepted",accepted()),null);return;
                    }
                    if("consent".equals(op)) {
                        boolean allow=args.getBoolean("allow");
                        support.consent(allow,args.optBoolean("stats",false));
                        if(!allow){
                            sessions.timing.setEnabled(false);
                            ledger=null;shortcut="";recoveredDraft=null;uiReady=false;
                            UPDATE_IO.execute(()->{try{updater.withdraw();}catch(Exception ignored){}});
                        }
                        reply(id,result.put("accepted",allow),null);
                        return;
                    }
                    Ledger.require(accepted(),"请先查看隐私政策");
                    if("timingStatus".equals(op)||"timingSet".equals(op)){
                        final boolean change="timingSet".equals(op);
                        final boolean enable=change&&args.getBoolean("enabled");
                        final boolean retry=args.optBoolean("retry",false);
                        runOnUiThread(()->{
                            if(closed)return;
                            try{
                                Ledger.require(accepted(),"请先查看隐私政策");
                                if(change){sessions.timing.setEnabled(enable);if(enable)startTiming();}
                                if(retry&&resumed)sessions.timing.flush();
                                reply(id,sessions.status(),null);
                            }catch(Exception e){error(id,e,"无法读取会话计时");}
                        });
                        return;
                    }
                    if("supportLocal".equals(op)){
                        reply(id,support.local(args),null);return;
                    }
                    if("supportNetwork".equals(op)){
                        Support.NET.execute(()->{
                            if(closed)return;
                            try{reply(id,support.send(args),null);}
                            catch(Exception e){error(id,e,"暂时无法连接谷屿，请稍后重试");}
                        });
                        return;
                    }
                    if(op.startsWith("update")){
                        UPDATE_IO.execute(()->{
                            try{
                                if(closed)return;
                                Ledger.require(accepted(),"请先查看隐私政策");
                                JSONObject info=updater.handle(op,args);
                                if(accepted())reply(id,info,null);else reply(id,null,"已暂停检查版本");
                            }catch(Exception e){error(id,e,"请检查网络、系统下载管理器或安装设置后重试");}
                        });return;
                    }
                    if(ledger==null)ledger=new Ledger(MainActivity.this);
                    switch(op) {
                        case "load":
                            result=withPreferences(ledger.load()).put("shortcut",shortcut);
                            shortcut="";
                            break;
                        case "ready":runOnUiThread(()->{uiReady=true;startTiming();deliverRecovered();deliverShortcut();});break;
                        case "save":
                            result=ledger.save(args.getJSONObject("data"),args.getString("revision"),args.optBoolean("clearDraft"));
                            if(args.optBoolean("clean")) ledger.forgetUnused();
                            break;
                        case "draft":
                            ledger.saveDraft(args.optJSONObject("draft"));
                            if(args.isNull("draft"))ledger.forgetUnused();
                            break;
                        case "nickname": {
                            // The local display name is intentionally outside the ledger and ZIP.
                            String name=args.getString("value").trim();
                            Ledger.require(name.length()>0 && name.length()<=48 &&
                                name.codePointCount(0,name.length())<=24 &&
                                !name.matches(".*[\\p{Cc}\\u202a-\\u202e\\u2066-\\u2069].*") &&
                                name.codePoints().anyMatch(c->!Character.isWhitespace(c) &&
                                    !Character.isSpaceChar(c) && Character.getType(c)!=Character.FORMAT),
                                "请填写有效的用户名");
                            Ledger.require(settings.edit().putString("nickname",name).commit(),"用户名保存失败，请重试");
                            break;
                        }
                        case "guided":
                            Ledger.require(!settings.getString("nickname","").isEmpty(),"请先填写用户名");
                            support.finishGuide();
                            runOnUiThread(()->startTiming());
                            break;
                        case "prefs":
                            settings.edit().putString("layout","list".equals(args.optString("layout"))?"list":"grid")
                                .putBoolean("hidden",args.optBoolean("hidden")).apply();
                            break;
                        case "photo": openPicker(id,PICK,args);return;
                        case "export": openPicker(id,EXPORT,args);return;
                        case "csv": openPicker(id,CSV,args);return;
                        case "inspect": openPicker(id,RESTORE,args);return;
                        case "cancelInspect":ledger.cancelInspect();break;
                        case "restore":result=withPreferences(ledger.restore(false));break;
                        case "undoRestore":result=withPreferences(ledger.restore(true));break;
                        case "dropPrevious":ledger.dropPrevious();break;
                        default:reply(id,null,"无法识别的操作");return;
                    }
                    reply(id,result,null);
                } catch(Exception e) { error(id,e,"暂时无法读写本地数据，请重试"); }
            });
        }
    }
    private Intent fallback(boolean images) {
        Intent intent=new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(images?"image/*":"*/*");
        if(images) intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true);
        intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
        return intent;
    }
    private void openPicker(int id,int code,JSONObject args) {
        runOnUiThread(()->{
            if(closed)return;
            if(requestId!=-1) { reply(id,null,"请先完成上一次选择"); return; }
            requestId=id;
            Intent intent;
            if(code==PICK) {
                if(Build.VERSION.SDK_INT>=33&&!args.optBoolean("files")) {
                    intent=new Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*");
                    int max=Math.min(Math.max(args.optInt("limit",20),1),MediaStore.getPickImagesMaxLimit());
                    if(max>1) intent.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX,max);
                    intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
                } else intent=fallback(true);
            } else if(code==RESTORE) intent=fallback(false);
            else {
                intent=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType(code==EXPORT?"application/zip":"text/csv");
                String name=(code==EXPORT?"谷屿备份-":args.optBoolean("resale")?"谷屿出谷明细-":"谷屿明细-")+LocalDate.now()+(code==EXPORT?".zip":".csv");
                intent.putExtra(Intent.EXTRA_TITLE,name);
                intent.putExtra(Intent.EXTRA_LOCAL_ONLY,true);
                if(code==CSV)csv=args.optString("text","");
            }
            try { startActivityForResult(intent,code); }
            catch(ActivityNotFoundException|SecurityException e) {
                if(code==PICK) {
                    try { startActivityForResult(fallback(true),PICK); return; } catch(Exception ignored) {}
                    try {
                        Intent choose=new Intent(Intent.ACTION_GET_CONTENT).setType("image/*")
                            .putExtra(Intent.EXTRA_ALLOW_MULTIPLE,true).putExtra(Intent.EXTRA_LOCAL_ONLY,true);
                        startActivityForResult(Intent.createChooser(choose,"选择谷子图片"),PICK); return;
                    } catch(Exception ignored) {}
                }
                requestId=-1;csv=null;
                reply(id,null,"请启用手机的相册或文件管理器后重试");
            }
        });
    }

    @Override protected void onActivityResult(int code,int result,Intent data) {
        super.onActivityResult(code,result,data);
        int id=requestId;
        requestId=-1;
        String csvData=csv;
        csv=null;
        boolean recovered=id<0 && code==PICK;

        if(id<0 && !recovered)return;
        if(result!=RESULT_OK||data==null){if(!recovered)reply(id,null,null);return;}
        IO.execute(()->{
            try {
                Ledger.require(accepted(),"请先查看隐私政策");
                if(ledger==null)ledger=new Ledger(MainActivity.this);
                Uri uri=data.getData();
                JSONObject response=new JSONObject();
                if(code==PICK) {
                    LinkedHashSet<Uri> uris=new LinkedHashSet<>();
                    ClipData clip=data.getClipData();
                    if(clip!=null) for(int i=0;i<clip.getItemCount()&&i<20;i++) uris.add(clip.getItemAt(i).getUri());
                    if(uri!=null)uris.add(uri);
                    uris.remove(null);
                    JSONArray photos=new JSONArray();
                    int skipped=0;
                    for(Uri u:uris){
                        try { photos.put(ledger.importPhoto(u)); }
                        catch(Exception e) { ++skipped; }
                    }
                    if(recovered) {
                        JSONObject updated=photos.length()>0?ledger.attachToDraft(photos):null;

                        if(updated!=null)runOnUiThread(()->{recoveredDraft=updated;deliverRecovered();});
                        return;
                    }
                    Ledger.require(photos.length()>0,"无法读取所选图片，请尝试从文件中选择");
                    response.put("pics",photos).put("skipped",skipped);
                } else {
                    Ledger.require(uri!=null && "content".equals(uri.getScheme()),"请选择手机中的文件");
                    if(code==RESTORE) {
                        try(InputStream in=getContentResolver().openInputStream(uri)) {
                            Ledger.require(in!=null,"备份文件无法打开");
                            response.put("data",ledger.inspect(in));
                        }
                    } else {
                        try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")) {
                            Ledger.require(out!=null,"无法写入，请换一个文件夹");
                            if(code==EXPORT) ledger.exportZip(out);
                            else if(code==CSV && csvData!=null) out.write(csvData.getBytes(StandardCharsets.UTF_8));
                            else throw new IOException("导出内容为空");
                        }
                        if(code==EXPORT) {
                            String now=LocalDate.now().toString();
                            settings.edit().putString("lastBackup",now).apply();
                            response.put("lastBackup",now);
                        }
                    }
                }
                reply(id,response,null);
            } catch(Exception e) {
                if(!recovered)error(id,e,code==RESTORE?"备份校验失败，当前记录未替换":code==PICK?"图片读取失败，请重试":"导出未完成，请检查存储空间");
            }
        });
    }
}
