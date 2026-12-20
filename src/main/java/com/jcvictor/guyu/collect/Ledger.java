package com.jcvictor.guyu.collect;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.net.Uri;
import android.os.Build;
import android.util.AtomicFile;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.*;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/**
 * All mutations are serialized by MainActivity's single IO worker.
 * Only immutable content-addressed WebP files are accessed by WebView threads.
 * The current ledger is an atomic, versioned JSON snapshot. A seed is read only
 * on a fresh installation. A missing/corrupt file after initialization is an error.
 */
final class Ledger {
    static final Pattern KEY = Pattern.compile("[a-f0-9]{64}");
    private static final int MAX_DATA = 32 * 1024 * 1024;
    private static final int MAX_PHOTO = 32 * 1024 * 1024;
    private static final long MAX_ARCHIVE = 16L * 1024 * 1024 * 1024;
    private final Context context;
    private final File images, thumbs;
    private final AtomicFile current, previous, draft;
    private byte[] staged;
    private String stagedAt;
    private String revision;
    private final Set<String> newKeys = new HashSet<>();

    Ledger(Context ctx) throws Exception {
        context=ctx.getApplicationContext();
        File root=context.getFilesDir();
        current=new AtomicFile(new File(root,"guyu-v1.json"));
        previous=new AtomicFile(new File(root,"before-restore.json"));
        draft=new AtomicFile(new File(root,"editor-v1.json"));
        images=new File(root,"photos");
        thumbs=new File(context.getCacheDir(),"previews");
        ensureDir(images); ensureDir(thumbs);
    }

    static void require(boolean ok,String msg) throws IOException {
        if(!ok) throw new IOException(msg);
    }
    private static void ensureDir(File dir) throws IOException {
        require(dir.isDirectory()||dir.mkdirs(),"无法创建本地图片目录，请检查存储空间");
    }
    static byte[] read(InputStream in, int limit) throws IOException {
        require(in!=null,"文件无法打开");
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        byte[] buf=new byte[32768];
        int n;
        while((n=in.read(buf))!=-1) {
            require(n<=limit-out.size(),"单个文件过大");
            out.write(buf,0,n);
        }
        return out.toByteArray();
    }
    private static byte[] bytes(String value) { return value.getBytes(StandardCharsets.UTF_8); }
    private static String string(byte[] value) { return new String(value,StandardCharsets.UTF_8); }
    static String hash(byte[] data) throws Exception {
        byte[] sha=MessageDigest.getInstance("SHA-256").digest(data);
        final char[] hex="0123456789abcdef".toCharArray();
        char[] result=new char[sha.length*2];
        for(int i=0;i<sha.length;i++) {
            result[i*2]=hex[(sha[i]&0xff)>>>4];
            result[i*2+1]=hex[sha[i]&15];
        }
        return new String(result);
    }
    static void atomic(AtomicFile file,byte[] data) throws IOException {
        FileOutputStream out=null;
        try {
            out=file.startWrite();
            out.write(data);
            out.getFD().sync();
            file.finishWrite(out);
            out=null;
            if(!file.getBaseFile().isFile()||file.getBaseFile().length()!=data.length) throw new IOException();
        } catch(IOException e) {
            if(out!=null) file.failWrite(out);
            throw new IOException("保存失败，请检查剩余空间后重试");
        }
    }
    private static JSONObject object(byte[] raw) throws Exception {
        require(raw.length<=MAX_DATA,"记录文件过大");
        return new JSONObject(string(raw));
    }
    private static void addPics(Set<String> set, JSONObject x) throws Exception {
        JSONArray refs=x.getJSONArray("pics");
        require(refs.length()<=20,"每条最多放 20 张图片");
        for(int i=0;i<refs.length();i++) {
            String key=refs.getString(i);
            require(KEY.matcher(key).matches(),"图片索引损坏");
            set.add(key);
        }
    }
    private static Set<String> refs(JSONObject db) throws Exception {
        require(db.getInt("schema")==1 && db.getJSONArray("series").length()<=50000,"不支持的备份格式");
        JSONArray items=db.getJSONArray("items");
        require(items.length()<=100000,"记录太多");
        Set<String> set=new LinkedHashSet<>();
        for(int i=0;i<items.length();i++) addPics(set,items.getJSONObject(i));
        return set;
    }
    private boolean exists(String key) {
        return new File(images,key+".webp").isFile();
    }
    private void checkMedia(JSONObject db) throws Exception {
        for(String key:refs(db)) require(exists(key),"有图片缺失，未覆盖现有数据");
    }
    private byte[] getData() throws Exception {
        try {
            return current.readFully();
        } catch(FileNotFoundException e) {
            if(context.getSharedPreferences("guyu",0).getBoolean("started",false) || exists(previous) || exists(draft))
                throw new IOException("本机记录文件缺失，请恢复备份");
            byte[] seed;
            try(InputStream in=context.getAssets().open("seed/ledger.json")) { seed=read(in,128); }
            require("{\"schema\":1,\"series\":[],\"items\":[]}".equals(string(seed)),"新建清单校验失败");
            checkMedia(object(seed));
            atomic(current,seed);
            context.getSharedPreferences("guyu",0).edit().putBoolean("started",true).apply();
            return seed;
        }
    }
    private static boolean exists(AtomicFile file) {
        return file.getBaseFile().isFile()||new File(file.getBaseFile()+".bak").isFile();
    }
    private static JSONObject optional(AtomicFile file) throws Exception {
        if(!exists(file)) return null;
        return object(file.readFully());
    }

    JSONObject load() throws Exception {
        byte[] raw=getData();
        JSONObject data=object(raw);
        revision=hash(raw);
        Set<String> refs=refs(data);
        int missing=0;
        for(String key:refs) if(!exists(key)) missing++;
        JSONObject edit=null;
        try { edit=optional(draft); } catch(Exception ignored) { /* Keep corrupt draft for recovery. */ }
        if(missing==0 && staged==null) clean();
        return new JSONObject().put("data",data).put("revision",revision).put("missing",missing)
             .put("draft",edit==null?JSONObject.NULL:edit).put("prior",exists(previous));
    }
    void saveDraft(JSONObject value) throws Exception {
        if(value==null) { draft.delete(); return; }
        byte[] raw=bytes(value.toString());
        require(raw.length<512*1024,"草稿太大");
        Set<String> keys=new HashSet<>();
        addPics(keys,value.getJSONObject("item"));
        for(String k:keys) require(exists(k),"草稿图片缺失");
        atomic(draft,raw);
    }
    JSONObject attachToDraft(JSONArray photos) throws Exception {
        JSONObject edit=optional(draft);
        if(edit==null || !hash(getData()).equals(edit.optString("revision")))return null;
        JSONArray old=edit.getJSONObject("item").getJSONArray("pics");
        Set<String> keys=new HashSet<>();
        for(int i=0;i<old.length();i++)keys.add(old.getString(i));
        for(int i=0;i<photos.length() && old.length()<20;i++) {
            String key=photos.getString(i);
            if(keys.add(key))old.put(key);
        }
        edit.put("dirty",true);
        saveDraft(edit);
        newKeys.clear();
        return edit;
    }
    private void verifyRevision(String expected) throws Exception {
        require(expected!=null && expected.equals(revision) && expected.equals(hash(getData())),"数据已变化，请重新打开应用");
    }
    JSONObject save(JSONObject data, String expected, boolean clearDraft) throws Exception {
        verifyRevision(expected);
        checkMedia(data);
        byte[] raw=bytes(data.toString());
        require(raw.length<=MAX_DATA,"记录文件已超过当前版本容量，请先备份");
        atomic(current,raw);
        revision=hash(raw);
        if(clearDraft) draft.delete();
        newKeys.removeAll(refs(data));
        return new JSONObject().put("revision",revision);
    }

    InputStream photo(String key,boolean small) throws IOException {
        require(KEY.matcher(key).matches(),"图片索引无效");
        String filename=key+".webp";
        File full=new File(images,filename);
        if(!small) return new FileInputStream(full);
        File thumb=new File(thumbs,filename);
        if(!thumb.isFile() && full.isFile()) {
            synchronized(thumbs) {
                if(!thumb.isFile()) {
                    try {
                        BitmapFactory.Options opt=new BitmapFactory.Options();
                        opt.inJustDecodeBounds=true;
                        BitmapFactory.decodeFile(full.toString(),opt);
                        opt.inSampleSize=1;
                        while(Math.max(opt.outWidth,opt.outHeight)/opt.inSampleSize>896) opt.inSampleSize*=2;
                        opt.inJustDecodeBounds=false;
                        Bitmap b=BitmapFactory.decodeFile(full.toString(),opt);
                        if(b!=null) {
                            try { preview(b,thumb); } finally { b.recycle(); }
                        }
                    } catch(Exception ignored) { /* Full size is still available. */ }
                }
            }
        }
        return new FileInputStream(thumb.isFile()?thumb:full);
    }
    @SuppressWarnings("deprecation")
    private static byte[] encode(Bitmap b,int quality) throws IOException {
        ByteArrayOutputStream out=new ByteArrayOutputStream();
        boolean ok=b.compress(Build.VERSION.SDK_INT>=30?Bitmap.CompressFormat.WEBP_LOSSY:Bitmap.CompressFormat.WEBP,quality,out);
        require(ok && out.size()>0 && out.size()<=MAX_PHOTO,"图片编码失败或过大");
        return out.toByteArray();
    }
    private void preview(Bitmap b,File target) throws IOException {
        ensureDir(thumbs);
        double ratio=Math.min(1.0,448.0/Math.max(b.getWidth(),b.getHeight()));
        Bitmap tiny=Bitmap.createScaledBitmap(b,Math.max(1,(int)(ratio*b.getWidth())),Math.max(1,(int)(ratio*b.getHeight())),true);
        try { atomic(new AtomicFile(target),encode(tiny,84)); }
        finally { if(tiny!=b) tiny.recycle(); }
    }
    String importPhoto(Uri uri) throws Exception {
        require("content".equals(uri.getScheme()),"请选择来自相册或文件管理器的图片");
        ImageDecoder.Source src=ImageDecoder.createSource(context.getContentResolver(),uri);
        Bitmap b=ImageDecoder.decodeBitmap(src,(decoder,info,source)->{
            int width=info.getSize().getWidth(),height=info.getSize().getHeight();
            double scale=Math.min(1.0,4096.0/Math.max(width,height));
            scale=Math.min(scale,Math.sqrt(12000000.0/((double)width*height)));
            decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            if(scale<1) decoder.setTargetSize(Math.max(1,(int)(width*scale)),Math.max(1,(int)(height*scale)));
        });
        try {
            byte[] data=encode(b,93);
            String key=hash(data);
            if(!exists(key)) {
                atomic(new AtomicFile(new File(images,key+".webp")),data);
                newKeys.add(key);
                try { preview(b,new File(thumbs,key+".webp")); } catch(IOException ignored) {}
            }
            return key;
        } finally { b.recycle(); }
    }

    private static void entry(ZipOutputStream zip,String name,byte[] data) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(data);
        zip.closeEntry();
    }
    // An immediate backup after an upgrade can run before the next save.
    // Correct a copy of legacy platform fields only, retaining the original
    // on-disk revision and any pending photo/entry draft. Never edit notes.
    private static final Pattern MARKET_NAME=Pattern.compile("[闲咸閑閒][鱼魚]");
    private static final Pattern SHOP_NAME=Pattern.compile("乐[库酷]淘");
    private static boolean fixPlatform(JSONObject row,String key) throws JSONException {
        if(!(row.opt(key) instanceof String))return false;
        String value=row.getString(key);
        if(value.isEmpty())return false;
        String fixed=SHOP_NAME.matcher(MARKET_NAME.matcher(value).replaceAll("闲鱼")).replaceAll("乐酷淘");
        if(value.equals(fixed))return false;
        row.put(key,fixed);
        return true;
    }
    private static boolean fixPlatforms(JSONObject db) throws JSONException {
        JSONArray items=db.getJSONArray("items");
        boolean changed=false;
        for(int i=0;i<items.length();i++){
            JSONObject item=items.getJSONObject(i);
            changed|=fixPlatform(item,"channel");
            changed|=fixPlatform(item,"rawChannel");
            for(String k:new String[]{"offers","sales"}){
                JSONArray rows=item.optJSONArray(k);
                if(rows!=null)for(int n=0;n<rows.length();n++)changed|=fixPlatform(rows.getJSONObject(n),"platform");
            }
        }
        return changed;
    }
    void exportZip(OutputStream stream) throws Exception {
        byte[] data=getData();
        JSONObject ledger=object(data);
        Set<String> keys=refs(ledger);
        if(fixPlatforms(ledger))data=bytes(ledger.toString());
        try(ZipOutputStream z=new ZipOutputStream(new BufferedOutputStream(stream,65536))) {
            entry(z,"ledger.json",data);
            entry(z,"ledger.sha256",bytes(hash(data)));
            z.setLevel(0);
            for(String key:keys) {
                try(InputStream in=photo(key,false)) {
                    byte[] img=read(in,MAX_PHOTO);
                    require(hash(img).equals(key),"有图片未通过校验，备份没有完成");
                    entry(z,"images/"+key+".webp",img);
                }
            }
        }
    }
    private static boolean isWebP(byte[] bytes) {
        if(bytes.length<12||bytes[0]!='R'||bytes[1]!='I'||bytes[2]!='F'||bytes[3]!='F'||bytes[8]!='W'||bytes[9]!='E'||bytes[10]!='B'||bytes[11]!='P')return false;
        BitmapFactory.Options opt=new BitmapFactory.Options();
        opt.inJustDecodeBounds=true;
        BitmapFactory.decodeByteArray(bytes,0,bytes.length,opt);
        return opt.outHeight>0 && opt.outWidth>0 && (long)opt.outHeight*opt.outWidth<=64000000L;
    }
    // Read only fixed member names, enforce byte limits and hashes. Never extract
    // an archive path directly. The existing ledger remains untouched until confirm.
    JSONObject inspect(InputStream stream) throws Exception {
        staged=null;
        stagedAt=revision;
        try(ZipInputStream zip=new ZipInputStream(new BufferedInputStream(stream,65536))) {
            ZipEntry ledger=zip.getNextEntry();
            require(ledger!=null && "ledger.json".equals(ledger.getName()),"请选择谷屿导出的完整 ZIP 备份");
            byte[] raw=read(zip,MAX_DATA);
            ZipEntry digest=zip.getNextEntry();
            require(digest!=null && "ledger.sha256".equals(digest.getName()) && hash(raw).equals(string(read(zip,128))),"备份数据校验失败");
            JSONObject data=object(raw);
            Set<String> keys=refs(data);
            long size=raw.length;
            for(ZipEntry e=zip.getNextEntry();e!=null;e=zip.getNextEntry()) {
                String name=e.getName();
                require(name.matches("images/[0-9a-f]{64}\\.webp"),"备份含有未知文件");
                String key=name.substring(7,71);
                require(keys.remove(key),"备份图片索引重复或无效");
                byte[] img=read(zip,MAX_PHOTO);
                size+=img.length;
                require(size<=MAX_ARCHIVE && hash(img).equals(key)&&isWebP(img),"备份图片损坏或超出限制");
                {
                    File local=new File(images,key+".webp");
                    boolean write=true;
                    if(local.isFile()) {
                        try(InputStream in=new FileInputStream(local)) { write=!hash(read(in,MAX_PHOTO)).equals(key); }
                    }
                    if(write) atomic(new AtomicFile(local),img);
                }
            }
            require(keys.isEmpty(),"备份图片不完整，原数据已保留");
            staged=raw;
            return data;
        } catch(Exception e) {
            clean();
            throw e;
        }
    }
    void cancelInspect() {
        staged=null;
        clean();
    }
    JSONObject restore(boolean undo) throws Exception {
        if(undo) {
            require(exists(previous),"找不到恢复前的记录");
            staged=previous.readFully();
            stagedAt=revision;
        }
        require(staged!=null,"请重新选择备份");
        verifyRevision(stagedAt);
        checkMedia(object(staged));
        byte[] old=getData();
        if(!undo) atomic(previous,old);
        atomic(current,staged);
        if(undo) previous.delete();
        staged=null;
        draft.delete();
        newKeys.clear();
        return load();
    }
    void dropPrevious() { previous.delete(); clean(); }
    void clean() {
        try {
            Set<String> used=refs(object(getData()));
            JSONObject before=optional(previous), editing=optional(draft);
            if(before!=null) used.addAll(refs(before));
            if(editing!=null) addPics(used,editing.getJSONObject("item"));
            if(staged!=null) used.addAll(refs(object(staged)));
            used.addAll(newKeys);
            for(File dir:new File[]{images,thumbs}) {
                File[] list=dir.listFiles();
                if(list==null) continue;
                for(File file:list) {
                    String name=file.getName();
                    if(name.matches("[0-9a-f]{64}\\.webp") && !used.contains(name.substring(0,64))) file.delete();
                }
            }
        } catch(Exception ignored) { /* If a manifest is unreadable, delete nothing. */ }
    }
    void forgetUnused() { newKeys.clear(); clean(); }
}
