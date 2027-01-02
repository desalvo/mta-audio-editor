package com.desalvo.mtaaudioeditor.mobile;

import android.app.Activity;
import android.content.SharedPreferences;
import android.view.Menu;
import android.webkit.WebView;
import java.util.concurrent.ExecutorService;
import android.app.AlertDialog;
import android.app.ProgressDialog;
import android.content.Intent;
import android.net.Uri;
import android.view.MenuItem;
import android.widget.Toast;

final class AppUpdates {
    static final boolean PLAY = false;
    private static final String PREF_UPDATE_CHANNEL = "update_channel";
    private final Activity activity;
    private final ExecutorService ioExecutor;
    private final SharedPreferences preferences;

    AppUpdates(Activity activity, ExecutorService executor, SharedPreferences preferences) {
        this.activity = activity;
        this.ioExecutor = executor;
        this.preferences = preferences;
    }

    void start(WebView webView) {
        webView.postDelayed(() -> checkForAppUpdate(false), 1200);
    }

    void addMenu(Menu menu) {
        menu.add("Canale aggiornamenti").setShowAsAction(MenuItem.SHOW_AS_ACTION_NEVER);
        menu.add("Controlla aggiornamenti").setShowAsAction(MenuItem.SHOW_AS_ACTION_NEVER);
    }

    boolean select(String title) {
        if ("Canale aggiornamenti".equals(title)) promptUpdateChannel();
        else if ("Controlla aggiornamenti".equals(title)) checkForAppUpdate(true);
        else return false;
        return true;
    }

    private String updateChannel() {
        return "early".equals(preferences.getString(PREF_UPDATE_CHANNEL, "stable")) ? "early" : "stable";
    }

    private void promptUpdateChannel() {
        String[] values = {"Stable · solo tag/release GitHub", "Early release · include i package di main"};
        int checked = "early".equals(updateChannel()) ? 1 : 0;
        new AlertDialog.Builder(activity)
                .setTitle("Canale aggiornamenti")
                .setSingleChoiceItems(values, checked, (dialog, which) -> {
                    preferences.edit().putString(PREF_UPDATE_CHANNEL, which == 1 ? "early" : "stable").apply();
                    dialog.dismiss();
                    checkForAppUpdate(true);
                })
                .setNegativeButton("Annulla", null)
                .show();
    }

    private void checkForAppUpdate(boolean manual) {
        GitHubUpdateManager.check(ioExecutor, BuildConfig.VERSION_NAME + "-r" + BuildConfig.MTA_REVISION, updateChannel(), (info, error) -> activity.runOnUiThread(() -> {
            if (error != null) {
                if (manual) Toast.makeText(activity, "Controllo aggiornamenti fallito: " + error.getMessage(), Toast.LENGTH_LONG).show();
                return;
            }
            if (info == null || !info.available) {
                if (manual) Toast.makeText(activity, "MTA Audio Editor è aggiornato (" + BuildConfig.VERSION_NAME + "-r" + BuildConfig.MTA_REVISION + ")", Toast.LENGTH_LONG).show();
                return;
            }
            String channelLabel = "early".equals(info.channel) ? "Early release" : "Stable";
            new AlertDialog.Builder(activity)
                    .setTitle("Aggiornamento disponibile")
                    .setMessage("MTA Audio Editor " + info.latestVersion + " è disponibile sul canale " + channelLabel + ".")
                    .setNegativeButton("Più tardi", null)
                    .setPositiveButton("Aggiorna", (d, which) -> {
                        if (info.assetUrl != null && !info.assetUrl.isEmpty()) {
                            ProgressDialog downloadDialog = new ProgressDialog(activity);
                            downloadDialog.setTitle("Download aggiornamento");
                            downloadDialog.setMessage("Connessione al server…");
                            downloadDialog.setProgressStyle(ProgressDialog.STYLE_HORIZONTAL);
                            downloadDialog.setMax(100);
                            downloadDialog.setCancelable(false);
                            downloadDialog.setIndeterminate(true);
                            downloadDialog.show();
                            GitHubUpdateManager.downloadAndInstall(activity, ioExecutor, info.assetUrl, info.assetName,
                              (received, total) -> activity.runOnUiThread(() -> {
                                  if (total > 0) {
                                      downloadDialog.setIndeterminate(false);
                                      downloadDialog.setProgress((int)Math.min(100, received * 100 / total));
                                      downloadDialog.setMessage(String.format(java.util.Locale.getDefault(), "%.1f / %.1f MB", received / 1048576.0, total / 1048576.0));
                                  } else {
                                      downloadDialog.setIndeterminate(true);
                                      downloadDialog.setMessage(String.format(java.util.Locale.getDefault(), "%.1f MB scaricati", received / 1048576.0));
                                  }
                              }), installError -> activity.runOnUiThread(() -> {
                                downloadDialog.dismiss();
                                if (installError != null) {
                                    Toast.makeText(activity, "Installazione non avviata: " + installError.getMessage(), Toast.LENGTH_LONG).show();
                                    try { activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(info.releaseUrl))); } catch (Exception ignored) {}
                                }
                            }));
                        } else {
                            try { activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(info.releaseUrl))); } catch (Exception ignored) {}
                        }
                    })
                    .show();
        }));
    }
}
