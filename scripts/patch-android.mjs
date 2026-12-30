// Патчит сгенерированный `cap add android` проект перед сборкой:
//  - подписывает debug-сборку репозиторным debug.keystore (чтобы APK ставился поверх старой версии);
//  - добавляет иконку уведомлений ic_stat_weather (её ждёт capacitor.config.json);
//  - добавляет виджет на главный экран с картинкой погоды и почасовыми иконками (провайдер, разметка, drawable ic_w_*, приёмник в манифесте);
//  - регистрирует плагин WidgetStore (им веб-часть пишет город/координаты для виджета и просит закрепить виджет).
// Скрипт идемпотентен: повторный запуск ничего не дублирует.
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const android = join(root, 'android');
if (!existsSync(join(android, 'app', 'build.gradle'))) {
  console.error('Нет проекта android/. Сначала выполните: npx cap add android');
  process.exit(1);
}
const app = join(android, 'app');
const main = join(app, 'src', 'main');
const pkgDir = join(main, 'java', 'ru', 'moya', 'pogoda');
mkdirSync(pkgDir, { recursive: true });
mkdirSync(join(main, 'res', 'layout'), { recursive: true });
mkdirSync(join(main, 'res', 'xml'), { recursive: true });
mkdirSync(join(main, 'res', 'drawable'), { recursive: true });

let changed = [];
const note = (s) => changed.push(s);

// --- Подпись debug-сборки репозиторным ключом ---------------------------------
const keystore = join(root, 'debug.keystore');
const gradlePath = join(app, 'build.gradle');
let gradle = readFileSync(gradlePath, 'utf8');
if (existsSync(keystore)) {
  copyFileSync(keystore, join(app, 'debug.keystore'));
  if (!gradle.includes('pogodaDebug')) {
    if (!gradle.includes('buildTypes {')) throw new Error('build.gradle: не найден buildTypes');
    gradle = gradle.replace(
      'buildTypes {',
      `signingConfigs {
        pogodaDebug {
            storeFile file('debug.keystore')
            storePassword 'android'
            keyAlias 'androiddebugkey'
            keyPassword 'android'
        }
    }
    buildTypes {
        debug {
            signingConfig signingConfigs.pogodaDebug
        }`,
    );
    note('debug.keystore + signingConfig в build.gradle');
  }
} else {
  console.warn('debug.keystore не найден — сборка подпишется стандартным отладочным ключом раннера');
}

// Версия из package.json; versionCode — номер запуска на GitHub Actions (иначе 1).
try {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const runNumber = Number(process.env.GITHUB_RUN_NUMBER);
  if (pkg.version && !/versionName/.test(gradle)) throw new Error('no versionName');
  if (pkg.version) gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${pkg.version}"`);
  if (Number.isFinite(runNumber) && runNumber > 0) {
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${runNumber}`);
  }
  note(`версия ${pkg.version || '?'}${Number.isFinite(runNumber) && runNumber > 0 ? ` (versionCode ${runNumber})` : ''}`);
} catch (e) {
  console.warn('Не удалось выставить версию:', e.message);
}
writeFileSync(gradlePath, gradle);

// --- Иконка уведомлений ---------------------------------------------------------
writeFileSync(join(main, 'res', 'drawable', 'ic_stat_weather.xml'), String.raw`<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp"
    android:viewportWidth="24" android:viewportHeight="24">
    <path android:fillColor="#FFFFFF"
        android:pathData="M19.35,10.04C18.67,6.59 15.64,4 12,4c-3.75,0 -6.85,2.79 -7.34,6.41 -1.75,0.52 -3,2.11 -3,4.09 0,2.42 1.96,4.5 4.5,4.5H18c2.76,0 5,-2.24 5,-5C23,12.16 21.26,10.54 19.35,10.04z" />
</vector>
`);
note('ic_stat_weather.xml (иконка уведомлений)');

// --- Картинки погоды для виджета (PNG в drawable-nodpi) ----------------------------
// Раньше у виджета не было ни одного ImageView — картинку ставить было некуда.
// Векторные drawable тут тоже не годятся: RemoteViews на ряде лаунчеров (Xiaomi/MIUI)
// их не рендерят, и виджет оставался пустым. Поэтому держим PNG (256px, те же картинки,
// что в веб-части) в icons/widget/ и копируем их как есть — они гарантированно покажутся.
{
  const srcDir = join(root, 'icons', 'widget');
  const dstDir = join(main, 'res', 'drawable-nodpi');
  const names = ['ic_w_sun', 'ic_w_moon', 'ic_w_cloud_sun', 'ic_w_cloud_moon', 'ic_w_cloud',
    'ic_w_fog', 'ic_w_rain', 'ic_w_drizzle', 'ic_w_snow', 'ic_w_storm'];
  if (existsSync(srcDir)) {
    mkdirSync(dstDir, { recursive: true });
    let copied = 0;
    for (const name of names) {
      const src = join(srcDir, `${name}.png`);
      if (existsSync(src)) { copyFileSync(src, join(dstDir, `${name}.png`)); copied++; }
    }
    if (copied) note(`картинки виджета PNG (${copied} шт. в drawable-nodpi)`);
    else console.warn('icons/widget/: нет PNG иконок виджета — виджет будет без картинок');
  } else {
    console.warn('icons/widget/ не найдена — виджет будет без картинок');
  }
}

// --- Виджет: разметка и описание --------------------------------------------------
writeFileSync(join(main, 'res', 'drawable', 'widget_bg.xml'), String.raw`<?xml version="1.0" encoding="utf-8"?>
<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">
    <corners android:radius="16dp" />
    <solid android:color="#E60B1526" />
    <stroke android:width="1dp" android:color="#33FFFFFF" />
</shape>
`);
writeFileSync(join(main, 'res', 'layout', 'widget_weather.xml'), String.raw`<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/widget_root"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="@drawable/widget_bg"
    android:orientation="vertical"
    android:padding="10dp">
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="horizontal"
        android:gravity="center_vertical">
        <TextView
            android:id="@+id/widget_city"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:ellipsize="end"
            android:maxLines="1"
            android:text="Моя погода"
            android:textColor="#FFFFFF"
            android:textSize="14sp"
            android:textStyle="bold" />
        <TextView
            android:id="@+id/widget_refresh"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:clickable="true"
            android:focusable="true"
            android:padding="6dp"
            android:text="⟳"
            android:textColor="#FFD98A"
            android:textSize="18sp" />
    </LinearLayout>
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="2dp"
        android:orientation="horizontal"
        android:gravity="center_vertical">
        <ImageView
            android:id="@+id/widget_icon"
            android:layout_width="56dp"
            android:layout_height="56dp"
            android:layout_marginEnd="8dp"
            android:contentDescription="Погода"
            android:src="@drawable/ic_w_cloud" />
        <LinearLayout
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:orientation="vertical">
            <LinearLayout
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:orientation="horizontal"
                android:gravity="center_vertical">
                <TextView
                    android:id="@+id/widget_temp"
                    android:layout_width="wrap_content"
                    android:layout_height="wrap_content"
                    android:text="--°"
                    android:textColor="#FFFFFF"
                    android:textSize="36sp"
                    android:textStyle="bold" />
                <TextView
                    android:id="@+id/widget_desc"
                    android:layout_width="0dp"
                    android:layout_height="wrap_content"
                    android:layout_marginStart="10dp"
                    android:layout_weight="1"
                    android:ellipsize="end"
                    android:maxLines="2"
                    android:text="обновление…"
                    android:textColor="#C9D6F2"
                    android:textSize="14sp" />
            </LinearLayout>
            <TextView
                android:id="@+id/widget_sub"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:ellipsize="end"
                android:maxLines="1"
                android:text=""
                android:textColor="#A9BCE0"
                android:textSize="11sp" />
            <TextView
                android:id="@+id/widget_updated"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:text=""
                android:textColor="#8FA3C8"
                android:textSize="10sp" />
        </LinearLayout>
    </LinearLayout>
    <LinearLayout
        android:id="@+id/widget_hours"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="6dp"
        android:orientation="horizontal">
        <LinearLayout
            android:id="@+id/widget_h1_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <TextView
                android:id="@+id/widget_h1_time"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#8FA3C8"
                android:textSize="10sp" />
            <ImageView
                android:id="@+id/widget_h1_icon"
                android:layout_width="26dp"
                android:layout_height="26dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h1_temp"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--°"
                android:textColor="#FFFFFF"
                android:textSize="12sp"
                android:textStyle="bold" />
            <TextView
                android:id="@+id/widget_h1_precip"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text=""
                android:textColor="#7EC8FF"
                android:textSize="9sp" />
        </LinearLayout>
        <LinearLayout
            android:id="@+id/widget_h2_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <TextView
                android:id="@+id/widget_h2_time"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#8FA3C8"
                android:textSize="10sp" />
            <ImageView
                android:id="@+id/widget_h2_icon"
                android:layout_width="26dp"
                android:layout_height="26dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h2_temp"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--°"
                android:textColor="#FFFFFF"
                android:textSize="12sp"
                android:textStyle="bold" />
            <TextView
                android:id="@+id/widget_h2_precip"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text=""
                android:textColor="#7EC8FF"
                android:textSize="9sp" />
        </LinearLayout>
        <LinearLayout
            android:id="@+id/widget_h3_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <TextView
                android:id="@+id/widget_h3_time"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#8FA3C8"
                android:textSize="10sp" />
            <ImageView
                android:id="@+id/widget_h3_icon"
                android:layout_width="26dp"
                android:layout_height="26dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h3_temp"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--°"
                android:textColor="#FFFFFF"
                android:textSize="12sp"
                android:textStyle="bold" />
            <TextView
                android:id="@+id/widget_h3_precip"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text=""
                android:textColor="#7EC8FF"
                android:textSize="9sp" />
        </LinearLayout>
        <LinearLayout
            android:id="@+id/widget_h4_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <TextView
                android:id="@+id/widget_h4_time"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#8FA3C8"
                android:textSize="10sp" />
            <ImageView
                android:id="@+id/widget_h4_icon"
                android:layout_width="26dp"
                android:layout_height="26dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h4_temp"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--°"
                android:textColor="#FFFFFF"
                android:textSize="12sp"
                android:textStyle="bold" />
            <TextView
                android:id="@+id/widget_h4_precip"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text=""
                android:textColor="#7EC8FF"
                android:textSize="9sp" />
        </LinearLayout>
        <LinearLayout
            android:id="@+id/widget_h5_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <TextView
                android:id="@+id/widget_h5_time"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#8FA3C8"
                android:textSize="10sp" />
            <ImageView
                android:id="@+id/widget_h5_icon"
                android:layout_width="26dp"
                android:layout_height="26dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h5_temp"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--°"
                android:textColor="#FFFFFF"
                android:textSize="12sp"
                android:textStyle="bold" />
            <TextView
                android:id="@+id/widget_h5_precip"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text=""
                android:textColor="#7EC8FF"
                android:textSize="9sp" />
        </LinearLayout>
        <LinearLayout
            android:id="@+id/widget_h6_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <TextView
                android:id="@+id/widget_h6_time"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#8FA3C8"
                android:textSize="10sp" />
            <ImageView
                android:id="@+id/widget_h6_icon"
                android:layout_width="26dp"
                android:layout_height="26dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h6_temp"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--°"
                android:textColor="#FFFFFF"
                android:textSize="12sp"
                android:textStyle="bold" />
            <TextView
                android:id="@+id/widget_h6_precip"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text=""
                android:textColor="#7EC8FF"
                android:textSize="9sp" />
        </LinearLayout>
    </LinearLayout>
</LinearLayout>
`);
writeFileSync(join(main, 'res', 'xml', 'widget_weather_info.xml'), String.raw`<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_description"
    android:initialLayout="@layout/widget_weather"
    android:minWidth="260dp"
    android:minHeight="160dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="4"
    android:targetCellHeight="3"
    android:updatePeriodMillis="1800000"
    android:widgetCategory="home_screen" />
`);
note('виджет: layout + widget_weather_info.xml (обновление раз в полчаса)');

// Строка описания виджета.
const stringsPath = join(main, 'res', 'values', 'strings.xml');
let strings = readFileSync(stringsPath, 'utf8');
if (!strings.includes('widget_description')) {
  strings = strings.replace('</resources>', '    <string name="widget_description">Погода в выбранном городе</string>\n</resources>');
  writeFileSync(stringsPath, strings);
}

// --- Виджет: Java-код ---------------------------------------------------------------
writeFileSync(join(pkgDir, 'WeatherWidgetProvider.java'), String.raw`package ru.moya.pogoda;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.view.View;
import android.widget.RemoteViews;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** Виджет «Моя погода»: город и координаты берёт из настроек weather_widget (пишет WidgetStorePlugin). */
public class WeatherWidgetProvider extends AppWidgetProvider {

    static final String ACTION_REFRESH = "ru.moya.pogoda.WIDGET_REFRESH";
    static final String PREFS = "weather_widget";

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        refreshAll(context, manager, widgetIds);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_REFRESH.equals(intent.getAction())) {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, WeatherWidgetProvider.class));
            refreshAll(context, manager, ids);
        }
    }

    static void refreshAll(final Context context, final AppWidgetManager manager, final int[] widgetIds) {
        if (widgetIds == null || widgetIds.length == 0) return;
        final SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
        // Сразу показываем последнее известное, потом обновляем из сети в фоновом потоке.
        for (int id : widgetIds) {
            manager.updateAppWidget(id, buildViews(context, prefs, null));
        }
        new Thread(() -> {
            String[] fresh = fetch(prefs);
            if (fresh != null) {
                // Запоминаем, чтобы следующий показ без сети тоже был с картинкой.
                String now = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());
                prefs.edit()
                        .putString("temp", fresh[0])
                        .putString("desc", fresh[1])
                        .putString("icon", fresh[2])
                        .putString("sub", fresh[3])
                        .putString("updated", "обновлено в " + now)
                        .apply();
            }
            for (int id : widgetIds) {
                manager.updateAppWidget(id, buildViews(context, prefs, fresh));
            }
        }).start();
    }

    private static RemoteViews buildViews(Context context, SharedPreferences prefs, String[] fresh) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_weather);
        String city = prefs.getString("city", "Москва");
        views.setTextViewText(R.id.widget_city, city);
        int[] hourCells = {R.id.widget_h1_cell, R.id.widget_h2_cell, R.id.widget_h3_cell,
                R.id.widget_h4_cell, R.id.widget_h5_cell, R.id.widget_h6_cell};
        int[] hourTimes = {R.id.widget_h1_time, R.id.widget_h2_time, R.id.widget_h3_time,
                R.id.widget_h4_time, R.id.widget_h5_time, R.id.widget_h6_time};
        int[] hourIcons = {R.id.widget_h1_icon, R.id.widget_h2_icon, R.id.widget_h3_icon,
                R.id.widget_h4_icon, R.id.widget_h5_icon, R.id.widget_h6_icon};
        int[] hourTemps = {R.id.widget_h1_temp, R.id.widget_h2_temp, R.id.widget_h3_temp,
                R.id.widget_h4_temp, R.id.widget_h5_temp, R.id.widget_h6_temp};
        int[] hourPrecip = {R.id.widget_h1_precip, R.id.widget_h2_precip, R.id.widget_h3_precip,
                R.id.widget_h4_precip, R.id.widget_h5_precip, R.id.widget_h6_precip};
        if (fresh != null) {
            views.setTextViewText(R.id.widget_temp, fresh[0]);
            views.setTextViewText(R.id.widget_desc, fresh[1]);
            views.setImageViewResource(R.id.widget_icon, iconRes(fresh[2]));
            views.setTextViewText(R.id.widget_sub, fresh[3]);
            String now = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());
            views.setTextViewText(R.id.widget_updated, "обновлено в " + now);
            for (int i = 0; i < 6; i++) {
                int b = 4 + i * 4;
                String time = b < fresh.length ? fresh[b] : "";
                String hIcon = b + 2 < fresh.length ? fresh[b + 2] : "";
                if (time != null && time.length() > 0 && hIcon != null && hIcon.length() > 0) {
                    views.setTextViewText(hourTimes[i], time);
                    views.setImageViewResource(hourIcons[i], iconRes(hIcon));
                    views.setTextViewText(hourTemps[i], fresh[b + 1]);
                    views.setTextViewText(hourPrecip[i], fresh[b + 3]);
                    views.setViewVisibility(hourCells[i], View.VISIBLE);
                } else {
                    views.setViewVisibility(hourCells[i], View.GONE);
                }
            }
        } else {
            views.setTextViewText(R.id.widget_temp, prefs.getString("temp", "--°"));
            views.setTextViewText(R.id.widget_desc, prefs.getString("desc", "нажмите, чтобы открыть"));
            views.setImageViewResource(R.id.widget_icon, iconRes(prefs.getString("icon", "cloud")));
            views.setTextViewText(R.id.widget_sub, prefs.getString("sub", ""));
            views.setTextViewText(R.id.widget_updated, prefs.getString("updated", ""));
            for (int cell : hourCells) views.setViewVisibility(cell, View.GONE);
        }
        Intent open = new Intent(context, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        PendingIntent openPi = PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_root, openPi);
        views.setOnClickPendingIntent(R.id.widget_temp, openPi);
        views.setOnClickPendingIntent(R.id.widget_city, openPi);
        views.setOnClickPendingIntent(R.id.widget_icon, openPi);

        Intent refresh = new Intent(context, WeatherWidgetProvider.class);
        refresh.setAction(ACTION_REFRESH);
        refresh.setData(Uri.parse("weatherwidget://" + System.currentTimeMillis()));
        PendingIntent refreshPi = PendingIntent.getBroadcast(context, 1, refresh,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        views.setOnClickPendingIntent(R.id.widget_refresh, refreshPi);
        return views;
    }

    /**
     * @return массив из 28 строк или null при сетевой ошибке:
     * {температура°, описание, имя иконки, строка подробностей,
     *  затем 6 раз: "HH:mm", температура°, "", имя иконки часа, вероятность осадков}.
     * (пустая строка на месте индекса 2 внутри часа не используется — см. сдвиг ниже)
     */
    private static String[] fetch(SharedPreferences prefs) {
        HttpURLConnection conn = null;
        try {
            double lat = parseDouble(prefs.getString("lat", null), 55.7558);
            double lon = parseDouble(prefs.getString("lon", null), 37.6173);
            String urlStr = String.format(Locale.US,
                    "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f"
                            + "&current=temperature_2m,apparent_temperature,weather_code,is_day,wind_speed_10m"
                            + "&hourly=temperature_2m,weather_code,is_day,precipitation_probability"
                            + "&daily=temperature_2m_max,temperature_2m_min"
                            + "&timezone=auto&forecast_days=2",
                    lat, lon);
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setConnectTimeout(10000);
            conn.setReadTimeout(10000);
            if (conn.getResponseCode() != 200) return null;
            StringBuilder sb = new StringBuilder();
            BufferedReader reader = new BufferedReader(new InputStreamReader(conn.getInputStream(), "UTF-8"));
            String line;
            while ((line = reader.readLine()) != null) sb.append(line);
            JSONObject root = new JSONObject(sb.toString());
            JSONObject current = root.optJSONObject("current");
            if (current == null) return null;
            double t = current.optDouble("temperature_2m", Double.NaN);
            if (Double.isNaN(t)) return null;
            int code = current.optInt("weather_code", -1);
            String[] out = new String[28];
            out[0] = formatTemp(t);
            out[1] = describe(code);
            out[2] = iconName(code, current.optInt("is_day", 1));
            out[3] = subLine(root, current);
            for (int i = 0; i < 6; i++) {
                out[4 + i * 4] = "";
                out[5 + i * 4] = "";
                out[6 + i * 4] = "";
                out[7 + i * 4] = "";
            }
            // Почасовые картинки на ближайшие 6 часов (ошибка здесь не должна ронять весь виджет).
            try {
                JSONObject hourly = root.optJSONObject("hourly");
                if (hourly != null) {
                    JSONArray times = hourly.optJSONArray("time");
                    JSONArray temps = hourly.optJSONArray("temperature_2m");
                    JSONArray codes = hourly.optJSONArray("weather_code");
                    JSONArray days = hourly.optJSONArray("is_day");
                    JSONArray probs = hourly.optJSONArray("precipitation_probability");
                    if (times != null && temps != null && codes != null) {
                        String nowIso = current.optString("time", "");
                        int start = 0;
                        for (int i = 0; i < times.length(); i++) {
                            if (times.optString(i).compareTo(nowIso) >= 0) { start = i; break; }
                            start = i;
                        }
                        for (int h = 0; h < 6; h++) {
                            int idx = start + 1 + h;
                            if (idx >= times.length()) break;
                            String iso = times.optString(idx, "");
                            String hhmm = iso.length() >= 16 ? iso.substring(11, 16) : iso;
                            double ht = temps.optDouble(idx, Double.NaN);
                            if (Double.isNaN(ht)) continue;
                            out[4 + h * 4] = hhmm;
                            out[5 + h * 4] = formatTemp(ht);
                            out[6 + h * 4] = iconName(codes.optInt(idx, -1), days != null ? days.optInt(idx, 1) : 1);
                            int prob = probs != null ? probs.optInt(idx, -1) : -1;
                            out[7 + h * 4] = prob >= 20 ? prob + "%" : "";
                        }
                    }
                }
            } catch (Exception ignored) {
                // почасовые картинки необязательны: главная иконка уже заполнена выше
            }
            return out;
        } catch (Exception e) {
            return null;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    /** Строка подробностей в стиле WeaWow: ощущается · днём · ночью · ветер. */
    private static String subLine(JSONObject root, JSONObject current) {
        StringBuilder sb = new StringBuilder();
        double feels = current.optDouble("apparent_temperature", Double.NaN);
        if (!Double.isNaN(feels)) sb.append("ощущается ").append(formatTemp(feels));
        try {
            JSONObject daily = root.optJSONObject("daily");
            if (daily != null) {
                JSONArray mx = daily.optJSONArray("temperature_2m_max");
                JSONArray mn = daily.optJSONArray("temperature_2m_min");
                if (mx != null && mn != null && mx.length() > 0 && mn.length() > 0) {
                    double dayT = mx.optDouble(0, Double.NaN);
                    double nightT = mn.optDouble(0, Double.NaN);
                    if (!Double.isNaN(dayT)) {
                        if (sb.length() > 0) sb.append(" · ");
                        sb.append("днём ").append(formatTemp(dayT));
                    }
                    if (!Double.isNaN(nightT)) {
                        if (sb.length() > 0) sb.append(" · ");
                        sb.append("ночью ").append(formatTemp(nightT));
                    }
                }
            }
        } catch (Exception ignored) { }
        double wind = current.optDouble("wind_speed_10m", Double.NaN);
        if (!Double.isNaN(wind)) {
            if (sb.length() > 0) sb.append(" · ");
            sb.append("ветер ").append(Math.round(wind / 3.6)).append(" м/с");
        }
        return sb.toString();
    }

    private static String formatTemp(double t) {
        return (t >= 0 ? "+" : "−") + Math.round(Math.abs(t)) + "°";
    }

    /** Имя иконки по WMO-коду — то же правило, что в веб-части (core.js codeInfo). */
    private static String iconName(int code, int isDay) {
        boolean day = isDay != 0;
        if (code == 0 || code == 1) return day ? "sun" : "moon";
        if (code == 2) return day ? "cloud-sun" : "cloud-moon";
        if (code == 45 || code == 48) return "fog";
        if (code >= 51 && code <= 57) return "drizzle";
        if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return "rain";
        if ((code >= 71 && code <= 77) || code == 85 || code == 86) return "snow";
        if (code >= 95) return "storm";
        return "cloud";
    }

    private static int iconRes(String name) {
        if (name == null) return R.drawable.ic_w_cloud;
        switch (name) {
            case "sun": return R.drawable.ic_w_sun;
            case "moon": return R.drawable.ic_w_moon;
            case "cloud-sun": return R.drawable.ic_w_cloud_sun;
            case "cloud-moon": return R.drawable.ic_w_cloud_moon;
            case "fog": return R.drawable.ic_w_fog;
            case "drizzle": return R.drawable.ic_w_drizzle;
            case "rain": return R.drawable.ic_w_rain;
            case "snow": return R.drawable.ic_w_snow;
            case "storm": return R.drawable.ic_w_storm;
            default: return R.drawable.ic_w_cloud;
        }
    }

    private static double parseDouble(String s, double fallback) {
        try { return s != null ? Double.parseDouble(s) : fallback; }
        catch (Exception e) { return fallback; }
    }

    private static String describe(int code) {
        if (code == 0) return "Ясно";
        if (code == 1 || code == 2) return "Переменная облачность";
        if (code == 3) return "Пасмурно";
        if (code == 45 || code == 48) return "Туман";
        if (code >= 51 && code <= 57) return "Морось";
        if (code >= 61 && code <= 67) return "Дождь";
        if (code >= 71 && code <= 77) return "Снег";
        if (code >= 80 && code <= 82) return "Ливень";
        if (code >= 85 && code <= 86) return "Снегопад";
        if (code >= 95) return "Гроза";
        return "—";
    }
}
`);
writeFileSync(join(pkgDir, 'WidgetStorePlugin.java'), String.raw`package ru.moya.pogoda;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Мост между веб-частью и виджетом: сохраняет город/координаты/погоду и обновляет виджеты. */
@CapacitorPlugin(name = "WidgetStore")
public class WidgetStorePlugin extends Plugin {

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(WeatherWidgetProvider.PREFS, Context.MODE_PRIVATE);
    }

    @PluginMethod
    public void set(PluginCall call) {
        SharedPreferences.Editor e = prefs().edit();
        String city = call.getString("city");
        if (city != null) e.putString("city", city);
        Double lat = call.getDouble("lat");
        if (lat != null) e.putString("lat", String.valueOf(lat));
        Double lon = call.getDouble("lon");
        if (lon != null) e.putString("lon", String.valueOf(lon));
        String temp = call.getString("temp");
        if (temp != null) e.putString("temp", temp);
        String desc = call.getString("desc");
        if (desc != null) e.putString("desc", desc);
        String icon = call.getString("icon");
        if (icon != null) e.putString("icon", icon);
        String sub = call.getString("sub");
        if (sub != null) e.putString("sub", sub);
        e.apply();
        updateWidgets();
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void pinWidget(PluginCall call) {
        AppWidgetManager manager = AppWidgetManager.getInstance(getContext());
        boolean supported = manager.isRequestPinAppWidgetSupported();
        boolean requested = false;
        if (supported) {
            ComponentName provider = new ComponentName(getContext(), WeatherWidgetProvider.class);
            requested = manager.requestPinAppWidget(provider, null, null);
        }
        JSObject ret = new JSObject();
        ret.put("supported", supported);
        ret.put("requested", requested);
        call.resolve(ret);
    }

    private void updateWidgets() {
        Context ctx = getContext();
        AppWidgetManager manager = AppWidgetManager.getInstance(ctx);
        int[] ids = manager.getAppWidgetIds(new ComponentName(ctx, WeatherWidgetProvider.class));
        if (ids.length == 0) return;
        Intent intent = new Intent(ctx, WeatherWidgetProvider.class);
        intent.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
        intent.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
        ctx.sendBroadcast(intent);
    }
}
`);
note('WeatherWidgetProvider.java + WidgetStorePlugin.java');

// Регистрация плагина в MainActivity (до super.onCreate).
const mainActivityPath = join(pkgDir, 'MainActivity.java');
let mainActivity = readFileSync(mainActivityPath, 'utf8');
if (!mainActivity.includes('WidgetStorePlugin')) {
  if (!mainActivity.includes('super.onCreate(savedInstanceState);')) {
    throw new Error('MainActivity.java: не найден super.onCreate');
  }
  mainActivity = mainActivity.replace(
    'super.onCreate(savedInstanceState);',
    'registerPlugin(WidgetStorePlugin.class);\n        super.onCreate(savedInstanceState);',
  );
  writeFileSync(mainActivityPath, mainActivity);
  note('registerPlugin(WidgetStorePlugin) в MainActivity');
}

// --- Манифест: приёмник виджета ------------------------------------------------------
const manifestPath = join(main, 'AndroidManifest.xml');
let manifest = readFileSync(manifestPath, 'utf8');
if (!manifest.includes('WeatherWidgetProvider')) {
  if (!manifest.includes('</application>')) throw new Error('AndroidManifest.xml: нет </application>');
  manifest = manifest.replace(
    '</application>',
    `        <receiver
            android:name=".WeatherWidgetProvider"
            android:exported="true"
            android:label="Моя погода">
            <intent-filter>
                <action android:name="android.appwidget.action.APPWIDGET_UPDATE" />
            </intent-filter>
            <meta-data
                android:name="android.appwidget.provider"
                android:resource="@xml/widget_weather_info" />
        </receiver>
    </application>`,
  );
  writeFileSync(manifestPath, manifest);
  note('receiver виджета в AndroidManifest.xml');
}

// --- Лончер-иконки из icons/icon-512.png (если есть) ---------------------------------
// На Android 8+ (minSdk 26) лончер использует адаптивную иконку:
// mipmap-anydpi-v26/ic_launcher.xml = @color/ic_launcher_background +
// @mipmap/ic_launcher_foreground. Поэтому заменяем ВСЕ три PNG в каждой
// плотности (включая foreground!), а фон адаптивной иконки красим в синий.
const icon512 = join(root, 'icons', 'icon-512.png');
if (existsSync(icon512)) {
  const resDir = join(main, 'res');
  let copied = 0;
  for (const dir of readdirSync(resDir)) {
    if (!/^mipmap-/.test(dir)) continue;
    for (const name of ['ic_launcher.png', 'ic_launcher_round.png', 'ic_launcher_foreground.png']) {
      const target = join(resDir, dir, name);
      if (existsSync(target)) { copyFileSync(icon512, target); copied++; }
    }
  }
  const bgColorPath = join(resDir, 'values', 'ic_launcher_background.xml');
  if (existsSync(bgColorPath)) {
    const xml = readFileSync(bgColorPath, 'utf8');
    const updated = xml.replace(/#[0-9A-Fa-f]{6,8}/, '#3D97F2');
    if (updated !== xml) { writeFileSync(bgColorPath, updated); copied++; }
  }
  if (copied) note(`launcher-иконки (${copied} файл.) заменены на icons/icon-512.png (включая адаптивный foreground)`);
}

console.log('patch-android: выполнено — ' + (changed.length ? changed.join('; ') : 'изменений не потребовалось (уже применено)'));
