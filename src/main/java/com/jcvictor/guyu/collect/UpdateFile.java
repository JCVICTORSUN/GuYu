package com.jcvictor.guyu.collect;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;

/** The system installer gets a temporary read grant for one fixed APK only. */
public final class UpdateFile extends ContentProvider {
    static File archive(Context ctx){return new File(ctx.getCacheDir(),"verified-update.apk");}
    static Uri uri(Context ctx){return Uri.parse("content://"+ctx.getPackageName()+".updates/verified-update.apk");}
    @Override public boolean onCreate(){return true;}
    @Override public String getType(Uri u){return uri(getContext()).equals(u)?ReleaseUpdate.MIME:null;}
    @Override public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException {
        if(!uri(getContext()).equals(u)||!"r".equals(mode))throw new FileNotFoundException();
        return ParcelFileDescriptor.open(archive(getContext()),ParcelFileDescriptor.MODE_READ_ONLY);
    }
    @Override public Cursor query(Uri u,String[] columns,String filter,String[] args,String sort){
        if(!uri(getContext()).equals(u))return null;
        String[] fields=columns!=null?columns:new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE};
        MatrixCursor result=new MatrixCursor(fields);
        MatrixCursor.RowBuilder row=result.newRow();
        for(String key:fields){
            if(OpenableColumns.DISPLAY_NAME.equals(key))row.add("Guyu-Android.apk");
            else if(OpenableColumns.SIZE.equals(key))row.add(archive(getContext()).length());
            else row.add(null);
        }
        return result;
    }
    @Override public Uri insert(Uri u,ContentValues data){throw new UnsupportedOperationException();}
    @Override public int update(Uri u,ContentValues data,String where,String[] args){throw new UnsupportedOperationException();}
    @Override public int delete(Uri u,String where,String[] args){throw new UnsupportedOperationException();}
}
