package com.desalvo.mtaaudioeditor.mobile;

import android.app.Activity;
import android.content.SharedPreferences;
import android.view.Menu;
import android.webkit.WebView;
import java.util.concurrent.ExecutorService;

/** The store manages updates. No background checks, download links or installer. */
final class AppUpdates {
    static final boolean PLAY = true;
    AppUpdates(Activity activity, ExecutorService executor, SharedPreferences preferences) {}
    void start(WebView webView) {}
    void addMenu(Menu menu) {}
    boolean select(String title) { return false; }
}
