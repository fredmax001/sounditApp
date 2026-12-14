package com.sounditent.app;

import android.Manifest;
import android.content.ContentValues;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

@CapacitorPlugin(
    name = "SoundItMedia",
    permissions = {
        @Permission(
            strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE },
            alias = "storage"
        )
    }
)
public class SoundItMediaPlugin extends Plugin {

    @PluginMethod
    public void saveToPhotos(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "storagePermissionCallback");
            return;
        }
        performSave(call);
    }

    @PermissionCallback
    private void storagePermissionCallback(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) {
            performSave(call);
        } else {
            call.reject("PERMISSION_DENIED");
        }
    }

    private void performSave(PluginCall call) {
        String base64Data = call.getString("base64Data");
        String imageUrl = call.getString("imageUrl");
        String filename = call.getString("filename", "soundit-payment-qr.png");
        if (filename == null || filename.trim().isEmpty()) {
            filename = "soundit-payment-qr.png";
        }
        final String finalFilename = filename;

        new Thread(() -> {
            try {
                byte[] rawBytes = null;
                if (base64Data != null && !base64Data.isEmpty()) {
                    String clean = base64Data.replaceFirst("^data:image/[^;]+;base64,", "");
                    rawBytes = Base64.decode(clean, Base64.DEFAULT);
                } else if (imageUrl != null && !imageUrl.isEmpty()) {
                    HttpURLConnection conn = (HttpURLConnection) new URL(imageUrl).openConnection();
                    conn.setConnectTimeout(10000);
                    conn.setReadTimeout(10000);
                    conn.setDoInput(true);
                    conn.connect();
                    try (InputStream is = conn.getInputStream(); ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                        byte[] buf = new byte[8192];
                        int len;
                        while ((len = is.read(buf)) != -1) {
                            bos.write(buf, 0, len);
                        }
                        rawBytes = bos.toByteArray();
                    } finally {
                        conn.disconnect();
                    }
                }

                if (rawBytes == null || rawBytes.length == 0) {
                    call.reject("INVALID_IMAGE");
                    return;
                }

                Bitmap decoded = BitmapFactory.decodeByteArray(rawBytes, 0, rawBytes.length);
                if (decoded == null) {
                    call.reject("INVALID_IMAGE");
                    return;
                }

                // Add 24px white quiet-zone padding when decoding raw image bytes natively
                int pad = 24;
                Bitmap padded = Bitmap.createBitmap(
                    decoded.getWidth() + pad * 2,
                    decoded.getHeight() + pad * 2,
                    Bitmap.Config.ARGB_8888
                );
                Canvas canvas = new Canvas(padded);
                canvas.drawColor(Color.WHITE);
                canvas.drawBitmap(decoded, pad, pad, null);

                ContentValues values = new ContentValues();
                values.put(MediaStore.Images.Media.DISPLAY_NAME, finalFilename);
                values.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    values.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Sound It");
                    values.put(MediaStore.Images.Media.IS_PENDING, 1);
                }

                Uri uri = getContext().getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values);
                if (uri == null) {
                    call.reject("SAVE_FAILED");
                    return;
                }

                try (OutputStream out = getContext().getContentResolver().openOutputStream(uri)) {
                    if (out == null || !padded.compress(Bitmap.CompressFormat.PNG, 100, out)) {
                        call.reject("SAVE_FAILED");
                        return;
                    }
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    values.clear();
                    values.put(MediaStore.Images.Media.IS_PENDING, 0);
                    getContext().getContentResolver().update(uri, values, null, null);
                }

                JSObject res = new JSObject();
                res.put("saved", true);
                call.resolve(res);
            } catch (Exception ex) {
                call.reject(ex.getMessage() != null ? ex.getMessage() : "SAVE_FAILED");
            }
        }).start();
    }
}
