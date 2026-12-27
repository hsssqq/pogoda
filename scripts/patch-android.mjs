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

// --- Картинки погоды для виджета (векторные drawable) -------------------------------
// Раньше у виджета не было ни одного ImageView — картинку ставить было некуда.
// Теперь провайдер кладёт сюда иконку по коду погоды (ic_w_sun, ic_w_rain, ...).
const circlePath = (cx, cy, r, flip = false) => {
  const s = flip ? 1 : 0;
  return `M ${cx - r} ${cy} a ${r} ${r} 0 1 ${s} ${2 * r} 0 a ${r} ${r} 0 1 ${s} ${-2 * r} 0 Z`;
};
const vPath = (fill, d) => `    <path android:fillColor="${fill}" android:pathData="${d}" />`;
const cloudPaths = (fill, dx, dy) => [
  circlePath(22 + dx, 40 + dy, 11),
  circlePath(36 + dx, 31 + dy, 14),
  circlePath(48 + dx, 40 + dy, 10),
  `M ${19.5 + dx} ${38 + dy} h 31 a 6.5 6.5 0 0 1 6.5 6.5 a 6.5 6.5 0 0 1 -6.5 6.5 h -31 a 6.5 6.5 0 0 1 -6.5 -6.5 a 6.5 6.5 0 0 1 6.5 -6.5 Z`,
].map((d) => vPath(fill, d)).join('\n');
const sunPaths = (cx, cy, r) => {
  let rays = '';
  for (let k = 0; k < 8; k++) {
    const a = (Math.PI / 4) * k;
    const x1 = (cx + (r + 3.5) * Math.cos(a)).toFixed(1), y1 = (cy + (r + 3.5) * Math.sin(a)).toFixed(1);
    const x2 = (cx + (r + 9) * Math.cos(a)).toFixed(1), y2 = (cy + (r + 9) * Math.sin(a)).toFixed(1);
    rays += `M${x1},${y1}L${x2},${y2}`;
  }
  return `    <path android:fillColor="#00000000" android:strokeColor="#FFB627" android:strokeWidth="4" android:strokeLineCap="round" android:pathData="${rays}" />\n` +
    vPath('#FFC93C', circlePath(cx, cy, r));
};
// Серп одним контуром: большая дуга по внешнему кругу + обратная дуга по внутреннему.
// (Два отдельных круга дали бы XOR, а не серп — проверено рендером.)
const moonPath = (cx, cy, r, dx, ir) => {
  const a = (r * r - ir * ir + dx * dx) / (2 * dx);
  const h = Math.sqrt(Math.max(0, r * r - a * a));
  const tx = (cx + a).toFixed(1), t1 = (cy - h).toFixed(1), t2 = (cy + h).toFixed(1);
  return `M ${tx} ${t1} A ${r} ${r} 0 1 0 ${tx} ${t2} A ${ir} ${ir} 0 0 1 ${tx} ${t1} Z`;
};
const CYAN = '#64B5FF';
const widgetDrawables = {
  ic_w_sun: sunPaths(32, 32, 12),
  ic_w_moon: vPath('#F5EBC0', moonPath(32, 32, 21, 12, 18)) + '\n' +
    vPath('#FFF3B0', circlePath(56, 12, 2)),
  ic_w_cloud: cloudPaths('#E8EEF9', 0, 6),
  ic_w_cloud_sun: sunPaths(21, 20, 8) + '\n' + cloudPaths('#E8EEF9', 4, 12),
  ic_w_cloud_moon: vPath('#F5EBC0', moonPath(19, 19, 9.5, 5.4, 8.1)) + '\n' +
    cloudPaths('#E8EEF9', 4, 12),
  ic_w_fog: cloudPaths('#E8EEF9', 0, -6) + '\n' +
    `    <path android:fillColor="#00000000" android:strokeColor="#C7D6EF" android:strokeWidth="4" android:strokeLineCap="round" android:pathData="M16,48L46,48M22,55L56,55M16,61L42,61" />`,
  ic_w_rain: cloudPaths('#E8EEF9', 0, -8) + '\n' +
    `    <path android:fillColor="#00000000" android:strokeColor="${CYAN}" android:strokeWidth="4" android:strokeLineCap="round" android:pathData="M25,47L21,56M35,49L31,58M45,47L41,56" />`,
  ic_w_drizzle: cloudPaths('#E8EEF9', 0, -8) + '\n' +
    [[22, 49], [32, 53], [42, 49], [27, 59], [37, 59]].map(([x, y]) => vPath(CYAN, circlePath(x, y, 2.3))).join('\n'),
  ic_w_snow: cloudPaths('#E8EEF9', 0, -8) + '\n' +
    [[22, 49], [32, 53], [42, 49], [27, 59], [37, 59]].map(([x, y]) => vPath('#FFFFFF', circlePath(x, y, 2.6))).join('\n'),
  ic_w_storm: cloudPaths('#93A5C4', 0, -8) + '\n' + vPath('#FFD23E', 'M34,39L24,56L31,56L27,64L43,47L36,47L40,39Z'),
};
for (const [name, inner] of Object.entries(widgetDrawables)) {
  writeFileSync(join(main, 'res', 'drawable', `${name}.xml`), String.raw`<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="64dp" android:height="64dp"
    android:viewportWidth="64" android:viewportHeight="64">
${inner}
</vector>
`);
}
note('картинки виджета ic_w_*.xml (10 иконок погоды)');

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
            android:layout_width="52dp"
            android:layout_height="52dp"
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
                    android:textSize="34sp"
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
                android:id="@+id/widget_updated"
                android:layout_width="match_parent"
                android:layout_height="wrap_content"
                android:layout_marginTop="2dp"
                android:text=""
                android:textColor="#8FA3C8"
                android:textSize="11sp" />
        </LinearLayout>
    </LinearLayout>
    <LinearLayout
        android:id="@+id/widget_hours"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_marginTop="4dp"
        android:orientation="horizontal">
        <LinearLayout
            android:id="@+id/widget_h1_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <ImageView
                android:id="@+id/widget_h1_icon"
                android:layout_width="24dp"
                android:layout_height="24dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h1_text"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#C9D6F2"
                android:textSize="10sp" />
        </LinearLayout>
        <LinearLayout
            android:id="@+id/widget_h2_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <ImageView
                android:id="@+id/widget_h2_icon"
                android:layout_width="24dp"
                android:layout_height="24dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h2_text"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#C9D6F2"
                android:textSize="10sp" />
        </LinearLayout>
        <LinearLayout
            android:id="@+id/widget_h3_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <ImageView
                android:id="@+id/widget_h3_icon"
                android:layout_width="24dp"
                android:layout_height="24dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h3_text"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#C9D6F2"
                android:textSize="10sp" />
        </LinearLayout>
        <LinearLayout
            android:id="@+id/widget_h4_cell"
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center_horizontal"
            android:orientation="vertical">
            <ImageView
                android:id="@+id/widget_h4_icon"
                android:layout_width="24dp"
                android:layout_height="24dp"
                android:contentDescription=""
                android:src="@drawable/ic_w_cloud" />
            <TextView
                android:id="@+id/widget_h4_text"
                android:layout_width="wrap_content"
                android:layout_height="wrap_content"
                android:maxLines="1"
                android:text="--:--"
                android:textColor="#C9D6F2"
                android:textSize="10sp" />
        </LinearLayout>
    </LinearLayout>
</LinearLayout>
`);
writeFileSync(join(main, 'res', 'xml', 'widget_weather_info.xml'), String.raw`<?xml version="1.0" encoding="utf-8"?>
<appwidget-provider xmlns:android="http://schemas.android.com/apk/res/android"
    android:description="@string/widget_description"
    android:initialLayout="@layout/widget_weather"
    android:minWidth="250dp"
    android:minHeight="140dp"
    android:resizeMode="horizontal|vertical"
    android:targetCellWidth="4"
    android:targetCellHeight="2"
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
        // Картинка погоды: свежая из сети или последняя сохранённая (её пишет приложение и fetch()).
        String iconName = fresh != null ? fresh[2] : prefs.getString("icon", "cloud");
        views.setImageViewResource(R.id.widget_icon, iconRes(iconName));
        int[] hourCells = {R.id.widget_h1_cell, R.id.widget_h2_cell, R.id.widget_h3_cell, R.id.widget_h4_cell};
        int[] hourIcons = {R.id.widget_h1_icon, R.id.widget_h2_icon, R.id.widget_h3_icon, R.id.widget_h4_icon};
        int[] hourTexts = {R.id.widget_h1_text, R.id.widget_h2_text, R.id.widget_h3_text, R.id.widget_h4_text};
        if (fresh != null) {
            views.setTextViewText(R.id.widget_temp, fresh[0]);
            views.setTextViewText(R.id.widget_desc, fresh[1]);
            String now = new SimpleDateFormat("HH:mm", Locale.getDefault()).format(new Date());
            views.setTextViewText(R.id.widget_updated, "обновлено в " + now);
            for (int i = 0; i < 4; i++) {
                String text = fresh.length > 3 + i * 3 ? fresh[3 + i * 3] : "";
                String hIcon = fresh.length > 5 + i * 3 ? fresh[5 + i * 3] : "";
                if (text != null && text.length() > 0 && hIcon != null && hIcon.length() > 0) {
                    views.setImageViewResource(hourIcons[i], iconRes(hIcon));
                    views.setTextViewText(hourTexts[i], text);
                    views.setViewVisibility(hourCells[i], View.VISIBLE);
                } else {
                    views.setViewVisibility(hourCells[i], View.GONE);
                }
            }
        } else {
            views.setTextViewText(R.id.widget_temp, prefs.getString("temp", "--°"));
            views.setTextViewText(R.id.widget_desc, prefs.getString("desc", "нажмите, чтобы открыть"));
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
     * @return массив из 15 строк или null при сетевой ошибке:
     * {температура°, описание, имя иконки, затем 4 раза: "HH:mm +t°", "", имя иконки часа}.
     */
    private static String[] fetch(SharedPreferences prefs) {
        HttpURLConnection conn = null;
        try {
            double lat = parseDouble(prefs.getString("lat", null), 55.7558);
            double lon = parseDouble(prefs.getString("lon", null), 37.6173);
            String urlStr = String.format(Locale.US,
                    "https://api.open-meteo.com/v1/forecast?latitude=%.4f&longitude=%.4f"
                            + "&current=temperature_2m,weather_code,is_day"
                            + "&hourly=temperature_2m,weather_code,is_day"
                            + "&timezone=auto&forecast_days=1",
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
            String[] out = new String[15];
            out[0] = formatTemp(t);
            out[1] = describe(code);
            out[2] = iconName(code, current.optInt("is_day", 1));
            for (int i = 0; i < 4; i++) {
                out[3 + i * 3] = "";
                out[4 + i * 3] = "";
                out[5 + i * 3] = "";
            }
            // Почасовые картинки на ближайшие 4 часа (ошибка здесь не должна ронять весь виджет).
            try {
                JSONObject hourly = root.optJSONObject("hourly");
                if (hourly != null) {
                    JSONArray times = hourly.optJSONArray("time");
                    JSONArray temps = hourly.optJSONArray("temperature_2m");
                    JSONArray codes = hourly.optJSONArray("weather_code");
                    JSONArray days = hourly.optJSONArray("is_day");
                    if (times != null && temps != null && codes != null) {
                        String nowIso = current.optString("time", "");
                        int start = 0;
                        for (int i = 0; i < times.length(); i++) {
                            if (times.optString(i).compareTo(nowIso) >= 0) { start = i; break; }
                            start = i;
                        }
                        for (int h = 0; h < 4; h++) {
                            int idx = start + 1 + h;
                            if (idx >= times.length()) break;
                            String iso = times.optString(idx, "");
                            String hhmm = iso.length() >= 16 ? iso.substring(11, 16) : iso;
                            double ht = temps.optDouble(idx, Double.NaN);
                            if (Double.isNaN(ht)) continue;
                            out[3 + h * 3] = hhmm + " " + formatTemp(ht);
                            out[5 + h * 3] = iconName(codes.optInt(idx, -1), days != null ? days.optInt(idx, 1) : 1);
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
