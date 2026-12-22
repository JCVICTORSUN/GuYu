package com.jcvictor.guyu.collect;

import android.content.SharedPreferences;
import java.io.*;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.security.SecureRandom;
import org.json.*;

final class Support {
    private static final String ROOT = "https://guyu.jcvictor.com/api/guyu/v1/";
    private static final String VERSION = "1.4.0";
    static final ExecutorService NET = Executors.newSingleThreadExecutor();
    private static volatile HttpsURLConnection eventConnection;
    private final SharedPreferences prefs;
    private final int policy;

    Support(SharedPreferences prefs, int policy) {
        this.prefs = prefs;
        this.policy = policy;
    }
    private static String token() {
        byte[] data = new byte[32];
        new SecureRandom().nextBytes(data);
        StringBuilder result = new StringBuilder(64);
        for (byte x : data) result.append(Character.forDigit((x >>> 4) & 15, 16)).append(Character.forDigit(x & 15, 16));
        return result.toString();
    }
    void consent(boolean allow, boolean stats) throws Exception {
        boolean onboarded = prefs.getBoolean("guided", false);
        SharedPreferences.Editor edit = prefs.edit().putInt("privacy", allow ? policy : 0)
                .putBoolean("countOffer", allow && !onboarded);
        if (!allow) edit.remove("firstPending");
        Ledger.require(edit.commit(), "未能保存隐私选择，请重试");
        if (!allow) cancelNetwork();
    }
    void finishGuide() throws Exception {
        SharedPreferences.Editor edit = prefs.edit().putBoolean("guided", true).remove("countOffer");
        if (!prefs.getBoolean("guided", false) && prefs.getBoolean("countOffer", false))
            edit.putString("firstPending", token()).putString("firstVersion", VERSION);
        Ledger.require(edit.commit(), "未能保存引导进度，请重试");
    }
    private void ensureReady() throws IOException {
        Ledger.require(prefs.getInt("privacy",0)==policy && prefs.getBoolean("guided",false), "请先完成引导");
    }
    private static void cancelNetwork() {
        HttpsURLConnection c = eventConnection;
        if(c!=null)new Thread(c::disconnect,"cancel-first-open").start();
    }
    private static void validId(String value) throws IOException {
        Ledger.require(value.matches("[a-f0-9]{64}"),"回执格式不正确");
    }
    private JSONArray localTickets() throws Exception {
        return new JSONArray(prefs.getString("supportReceipts","[]"));
    }
    private static void validateTicket(JSONObject t) throws Exception {
        Ledger.require(t.getString("category").matches("idea|bug|like|other") &&
            t.getString("version").matches("[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}") &&
            t.getString("state").matches("unsent|new|working|done|expired") &&
            t.getString("text").trim().length()>0 && t.getString("text").length()<=1200 &&
            t.getString("reply").length()<=4000 && t.toString().length()<=32000,"反馈内容格式不正确");
    }
    JSONObject local(JSONObject arg) throws Exception {
        ensureReady();
        String op=arg.getString("op");
        JSONObject result=new JSONObject();
        if("event".equals(op))return result.put("pending",prefs.getString("firstPending",""))
            .put("version",prefs.getString("firstVersion","")).put("sent",prefs.getBoolean("firstSent",false));
        if("cancel".equals(op)||"ack".equals(op)){
            boolean cancel="cancel".equals(op);
            if(!cancel&&!arg.getString("id").equals(prefs.getString("firstPending","")))return result;
            SharedPreferences.Editor edit=prefs.edit().remove("firstPending").remove("countOffer");
            if(!cancel)edit.putBoolean("firstSent",true);
            Ledger.require(edit.commit(),"请重试");
            if(cancel)cancelNetwork();
            return result;
        }
        JSONArray tickets=localTickets();
        if("list".equals(op))return result.put("items",tickets);
        Ledger.require("save".equals(op)||"remove".equals(op),"未知操作");
        JSONObject item="save".equals(op)?arg.getJSONObject("ticket"):null;
        String receipt=(item!=null?item:arg).getString("receipt");
        validId(receipt);
        if(item!=null)validateTicket(item);
        int old=-1;
        for(int i=0;i<tickets.length();i++){
            if(receipt.equals(tickets.getJSONObject(i).getString("receipt"))){old=i;break;}
        }
        if(old>=0){
            if(item==null)tickets.remove(old);
            else tickets.put(old,item);
        }else if(item!=null){
            Ledger.require(tickets.length()<30,"本机已保留30条反馈，请先清理旧记录");
            JSONArray all=new JSONArray().put(item);
            for(int i=0;i<tickets.length();i++)all.put(tickets.getJSONObject(i));
            tickets=all;
        }
        Ledger.require(prefs.edit().putString("supportReceipts",tickets.toString()).commit(),"未能保存反馈回执");
        return result;
    }
    // Network payloads are reconstructed from the pending event or a local ticket.
    // The WebView cannot supply a URL, headers, arbitrary fields or a ledger.
    JSONObject send(JSONObject arg) throws Exception {
        ensureReady();
        String op=arg.getString("op");
        boolean event="first-open".equals(op),metric="metric".equals(op);
        JSONObject payload=new JSONObject();
        if(event){
            String id=prefs.getString("firstPending","");
            validId(id);
            Ledger.require(id.equals(arg.getString("id")),"待发统计已取消");
            payload.put("id",id).put("version",prefs.getString("firstVersion",VERSION)).put("platform","android");
        }else if(metric){
            String id=arg.getString("id"),kind=arg.getString("kind");
            validId(id); Ledger.require(kind.matches("session_start|session_end"),"统计事件格式不正确");
            int duration=arg.optInt("duration",0); Ledger.require(duration>=0&&duration<=3600,"统计时长格式不正确");
            payload.put("id",id).put("kind",kind).put("duration",duration)
                .put("version",VERSION).put("platform","android");
        }else{
            Ledger.require("feedback".equals(op)||"status".equals(op)||"erase".equals(op),"未知操作");
            String receipt=arg.getString("receipt");
            validId(receipt);
            JSONArray items=localTickets();
            JSONObject record=null;
            for(int i=0;i<items.length();i++)if(receipt.equals(items.getJSONObject(i).getString("receipt")))record=items.getJSONObject(i);
            Ledger.require(record!=null,"未找到反馈回执");
            payload.put("receipt",receipt);
            if("feedback".equals(op)){
                validateTicket(record);
                payload.put("text",record.getString("text")).put("category",record.getString("category"))
                   .put("version",record.getString("version")).put("platform","android");
            }
        }
        byte[] bytes=payload.toString().getBytes(StandardCharsets.UTF_8);
        HttpsURLConnection c=(HttpsURLConnection)new URL(ROOT+op).openConnection();
        try{
            c.setInstanceFollowRedirects(false); c.setUseCaches(false);
            c.setConnectTimeout(5000);c.setReadTimeout(6000);
            c.setRequestMethod("POST");c.setDoOutput(true);
            c.setRequestProperty("Content-Type","application/json");
            c.setRequestProperty("Accept","application/json");
            c.setRequestProperty("User-Agent","GuYu");
            c.setFixedLengthStreamingMode(bytes.length);
            if(event||metric)eventConnection=c;
            ensureReady();
            if(event)Ledger.require(payload.getString("id").equals(prefs.getString("firstPending","")),"待发统计已取消");
            try(OutputStream out=c.getOutputStream()){out.write(bytes);}
            int status=c.getResponseCode();
            if(status==429)throw new IOException("操作过于频繁，请稍后再试");
            Ledger.require(status==200&&c.getContentType()!=null&&c.getContentType().startsWith("application/json"),"暂时无法连接谷屿，请稍后重试");
            JSONObject data;
            try(InputStream in=c.getInputStream()){
                data=new JSONObject(new String(Ledger.read(in,32768),StandardCharsets.UTF_8));
            }
            Ledger.require(data.optBoolean("ok",false),"服务器未确认，请重试");
            JSONObject result=new JSONObject().put("ok",true);
            if("feedback".equals(op)||"status".equals(op)){
                String state=data.getString("state"),reply=data.getString("reply");
                Ledger.require(state.matches("new|working|done|expired")&&reply.length()<=4000,"回复格式有误");
                result.put("state",state).put("reply",reply);
            }
            ensureReady();
            return result;
        }finally{if(event||metric)eventConnection=null;c.disconnect();}
    }
}

