package cn.chuanma.game;

import android.annotation.SuppressLint;
import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.provider.Settings;
import android.view.Surface;
import android.net.Uri;
import android.webkit.WebChromeClient;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.graphics.Insets;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.view.Gravity;
import android.widget.Button;
import android.widget.TextView;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;
import java.io.ByteArrayInputStream;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ConcurrentHashMap;

public final class MainActivity extends Activity {
    private static final String HOME = "https://mahjong.localhost/";
    private final ExecutorService workers = Executors.newFixedThreadPool(3);
    private final ConcurrentHashMap<Integer, ModelRequest> requests = new ConcurrentHashMap<>();
    private WebView web;
    private DiceMotion dice;
    private volatile LanHost room;
    private ValueCallback<Uri[]> picker;
    private PermissionRequest cameraRequest;
    private static final int ASK_CAMERA=35;
    private boolean fullscreen;
    private volatile boolean destroyed;
    private int priorOrientation=ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
    private final Runnable releaseOrientation=()->{
        if(!destroyed)setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
    };
    private LinearLayout launch;
    private Button retry;
    private TextView progress;

    private int dp(int n){return Math.round(n*getResources().getDisplayMetrics().density);}
    private void launchPanel(FrameLayout parent){
        launch=new LinearLayout(this);
        launch.setOrientation(LinearLayout.VERTICAL);
        launch.setGravity(Gravity.CENTER);
        launch.setClickable(true);
        launch.setBackgroundColor(0xfffbfaf5);
        launch.setPadding(dp(20),dp(8),dp(20),dp(8));
        ImageView mark=new ImageView(this);
        mark.setImageDrawable(getApplicationInfo().loadIcon(getPackageManager()));
        launch.addView(mark,new LinearLayout.LayoutParams(dp(76),dp(76)));
        TextView name=new TextView(this);
        name.setText(getTitle());name.setTextSize(22);name.setTextColor(0xff174c41);
        name.setPadding(0,dp(12),0,dp(6));launch.addView(name);
        progress=new TextView(this);progress.setText("正在准备牌桌…");progress.setTextSize(14);
        progress.setTextColor(0xff726447);progress.setGravity(Gravity.CENTER);launch.addView(progress);
        retry=new Button(this);retry.setText("重新载入");retry.setVisibility(View.GONE);
        retry.setOnClickListener(v->{retry.setEnabled(false);recreate();});
        LinearLayout.LayoutParams action=new LinearLayout.LayoutParams(dp(144),dp(52));
        action.topMargin=dp(12);launch.addView(retry,action);
        parent.addView(launch,new FrameLayout.LayoutParams(-1,-1));
        launch.postDelayed(()->{
            if(!destroyed&&launch.isShown()&&retry.getVisibility()==View.GONE)
                offerReload("启动时间较长，可以继续等待或重新载入。\n若反复出现，请更新 Android System WebView。");
        },12000);
    }
    private void offerReload(String reason){
        launch.setVisibility(View.VISIBLE);progress.setText(reason);retry.setVisibility(View.VISIBLE);
    }

    @SuppressLint("SetJavaScriptEnabled")
    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(0xfffbfaf5);
        setContentView(frame);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            frame.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
            frame.requestApplyInsets();
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        web = new WebView(this);
        dice = new DiceMotion(this, ms -> {
            if (!destroyed && HOME.equals(web.getUrl())) {
                web.evaluateJavascript(ms == ShakeDetector.DURATION
                    ? "window.onDiceShake && window.onDiceShake()"
                    : "window.onDiceProgress && window.onDiceProgress(" + ms + ")", null);
            }
        });
        web.setBackgroundColor(0xfffbfaf5);
        web.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                dice.enable(false);
            }
            @Override public void onPageFinished(WebView view,String url){
                if(destroyed||!HOME.equals(url))return;
                view.evaluateJavascript("!!document.querySelector('#root .app header')",value->{
                    if(destroyed)return;
                    if("true".equals(value))launch.setVisibility(View.GONE);
                    else view.postDelayed(()->{
                        if(destroyed)return;
                        view.evaluateJavascript("!!document.querySelector('#root .app header')",ready->{
                            if(destroyed)return;
                            if("true".equals(ready))launch.setVisibility(View.GONE);
                            else offerReload("牌桌未能打开。请重新载入，或更新 Android System WebView。");
                        });
                    },1500);
                });
            }
            @Override public void onReceivedError(WebView view,WebResourceRequest req,WebResourceError error){
                if(req.isForMainFrame()&&!destroyed)offerReload("本地游戏载入失败，请重试。");
            }
            @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail){
                if(view==web&&!destroyed){
                    stopWeb();
                    offerReload("游戏页面已关闭。可重新载入，从大厅恢复最近的单机进度。\n若你是房主，请重新创建房间。");
                }
                return true;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                return !req.isForMainFrame() || !HOME.equals(req.getUrl().toString());
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                if (req.isForMainFrame() && HOME.equals(req.getUrl().toString()) && "GET".equals(req.getMethod())) {
                    try {
                        return new WebResourceResponse("text/html", "utf-8", 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), getAssets().open("index.html"));
                    } catch (Exception ignored) { }
                }
                return new WebResourceResponse("text/plain", "utf-8", 403, "Forbidden", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public void onPermissionRequest(PermissionRequest req){
                String[] resources=req.getResources();
                // Only our embedded scanner may ask for a video stream. No microphone.
                if(destroyed||!HOME.equals(web.getUrl())||!HOME.equals(req.getOrigin().toString())||
                   resources.length!=1||!PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resources[0])||cameraRequest!=null){
                    req.deny();return;
                }
                if(checkSelfPermission(Manifest.permission.CAMERA)==PackageManager.PERMISSION_GRANTED){
                    req.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});return;
                }
                cameraRequest=req;
                try{requestPermissions(new String[]{Manifest.permission.CAMERA},ASK_CAMERA);}
                catch(Exception e){cameraRequest=null;req.deny();}
            }
            @Override public void onPermissionRequestCanceled(PermissionRequest req){
                if(cameraRequest==req)cameraRequest=null;
            }
            @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> result,FileChooserParams params){
                if(!HOME.equals(view.getUrl()))return false;
                if(picker!=null)picker.onReceiveValue(null);
                picker=result;
                Intent request=new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
                request.putExtra(Intent.EXTRA_MIME_TYPES,new String[]{"image/jpeg","image/png","image/webp"});
                try{startActivityForResult(request,19);}catch(Exception e){picker=null;result.onReceiveValue(null);}
                return true;
            }
        });
        web.addJavascriptInterface(new Bridge(), "ChuanmaAndroid");
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        launchPanel(frame);
        web.loadUrl(HOME);
    }

    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code!=ASK_CAMERA||cameraRequest==null)return;
        PermissionRequest pending=cameraRequest;cameraRequest=null;
        if(!destroyed&&HOME.equals(web.getUrl())&&results.length==1&&results[0]==PackageManager.PERMISSION_GRANTED)
            pending.grant(new String[]{PermissionRequest.RESOURCE_VIDEO_CAPTURE});
        else pending.deny();
    }

    private boolean rotationLocked(){
        return Settings.System.getInt(getContentResolver(),Settings.System.ACCELEROMETER_ROTATION,1)==0;
    }

    @SuppressWarnings("deprecation")
    private int screenDirection(){
        boolean portrait=getResources().getConfiguration().orientation==Configuration.ORIENTATION_PORTRAIT;
        int angle=getWindowManager().getDefaultDisplay().getRotation();
        if(portrait)return angle==Surface.ROTATION_180||angle==Surface.ROTATION_90?
            ActivityInfo.SCREEN_ORIENTATION_REVERSE_PORTRAIT:ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
        return angle==Surface.ROTATION_180||angle==Surface.ROTATION_270?
            ActivityInfo.SCREEN_ORIENTATION_REVERSE_LANDSCAPE:ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE;
    }

    private void orient(int id,String mode){
        if(destroyed)return;
        try{
            int request;
            if("landscape".equals(mode))request=ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE;
            else if("portrait".equals(mode))request=ActivityInfo.SCREEN_ORIENTATION_PORTRAIT;
            else if("system".equals(mode))request=ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
            else throw new IllegalArgumentException();
            web.removeCallbacks(releaseOrientation);
            if(request==ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED){
                // Some Android builds remember a forced rotation as the user's
                // locked direction. Restore the entry direction before releasing
                // the activity override. Never write system rotation settings.
                if(priorOrientation!=ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED&&rotationLocked()&&screenDirection()!=priorOrientation){
                    request=priorOrientation;
                    web.postDelayed(releaseOrientation,750);
                }
                priorOrientation=ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED;
            }else if(priorOrientation==ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED&&rotationLocked()){
                priorOrientation=screenDirection();
            }
            setRequestedOrientation(request);
            reply(id,mode,null);
        }catch(Exception e){reply(id,"","当前窗口不支持切换方向");}
    }

    @SuppressWarnings("deprecation")
    private void toggleFullscreen() {
        fullscreen = !fullscreen;
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = getWindow().getInsetsController();
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            if (fullscreen) c.hide(WindowInsets.Type.systemBars());
            else c.show(WindowInsets.Type.systemBars());
        } else {
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR |
                (fullscreen ? View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY : 0));
        }
    }

    private void back() {
        if(destroyed||launch.isShown()){moveTaskToBack(true);return;}
        web.evaluateJavascript("Boolean(window.gameBack && window.gameBack())", result -> {
            if (!"true".equals(result)) moveTaskToBack(true);
        });
    }
    @Override public void onBackPressed() { back(); }
    @Override protected void onActivityResult(int req,int status,Intent data){
        super.onActivityResult(req,status,data);
        if(req==19 && picker!=null){
            Uri uri=(status==RESULT_OK && data!=null)?data.getData():null;
            picker.onReceiveValue(uri!=null&&"content".equals(uri.getScheme())?new Uri[]{uri}:null);
            picker=null;
        }
    }
    private synchronized String roomControl(String action,JSONObject data) throws Exception {
        if(destroyed)throw new IllegalStateException();
        if(room!=null){room.close();room=null;}
        if(action.equals("lanOpen")){
            room=new LanHost(this);
            try{
                String info=room.start();
                  runOnUiThread(()->{if(!destroyed)web.setKeepScreenOn(true);});
                return info;
            }catch(Exception e){room.close();room=null;throw e;}
        }
        runOnUiThread(()->{if(!destroyed)web.setKeepScreenOn(false);});
        return "{}";
    }
    @Override protected void onPause() {
        if(!destroyed){
            dice.resume(false);
            if (HOME.equals(web.getUrl())) web.evaluateJavascript("window.onDicePause && window.onDicePause()", null);
            web.onPause();
        }
        super.onPause();
    }
    @Override protected void onResume() { super.onResume(); if(!destroyed){web.onResume();dice.resume(true);} }
    @Override protected void onDestroy() {
        stopWeb();
        super.onDestroy();
    }
    private synchronized void stopWeb(){
        if(destroyed)return;
        destroyed = true;
        dice.enable(false);
        if(room!=null)room.close();
        if(cameraRequest!=null){cameraRequest.deny();cameraRequest=null;}
        if(picker!=null){picker.onReceiveValue(null);picker=null;}
        for (ModelRequest r: requests.values()) r.cancel();
        workers.shutdownNow();
        web.removeJavascriptInterface("ChuanmaAndroid");
        if(web.getParent()!=null)((FrameLayout) web.getParent()).removeView(web);
        web.destroy();
    }

    private void reply(int id, String result, String error) {
        try {
            String value = new JSONObject().put("id", id).put("result", result).put("error", error).toString()
                .replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
            runOnUiThread(() -> {
                if (!destroyed && HOME.equals(web.getUrl())) web.evaluateJavascript("window.onNativeResult && window.onNativeResult(" + value + ")", null);
            });
        } catch (Exception ignored) { }
    }

    // Only the embedded document is reachable. Never expose a general browser or file API.
    public final class Bridge {
        @JavascriptInterface public void postMessage(String raw) {
            if (destroyed || raw == null || raw.length() > 1572864) return;
            try {
                JSONObject data = new JSONObject(raw);
                int id = data.getInt("id");
                String action = data.getString("action");
                if ("cancel".equals(action)) {
                    ModelRequest job = requests.remove(id);
                    if (job != null) job.cancel();
                } else if ("fullscreen".equals(action)) {
                    runOnUiThread(() -> { if (!destroyed) { toggleFullscreen(); reply(id, Boolean.toString(fullscreen), null); } });
                } else if ("diceMotion".equals(action) || "diceFeedback".equals(action)) {
                    runOnUiThread(() -> {
                        if (destroyed || !HOME.equals(web.getUrl())) return;
                        if ("diceMotion".equals(action)) reply(id,dice.enable(data.optBoolean("enabled",false)),null);
                        else { dice.feedback(data.optString("phase")); reply(id,"ok",null); }
                    });
                } else if ("orientation".equals(action)) {
                    String mode=data.getString("mode");
                    runOnUiThread(()->orient(id,mode));
                } else if ("lanOpen".equals(action)||"lanClose".equals(action)||"lanCall".equals(action)||"lanSync".equals(action)) {
                    workers.execute(()->{
                        try {
                            String value;
                            if(action.equals("lanCall"))value=LanHost.call(data.getString("address"),data.getString("body"));
                            else if(action.equals("lanSync"))value=room.sync(data);
                            else value=roomControl(action,data);
                            reply(id,value,null);
                        }catch(Exception e){reply(id,"",action.equals("lanOpen")?"无法开启局域网端口，请检查网络权限":"房间连接失败，请核对房主地址和 Wi-Fi");}
                    });
                } else if ("model".equals(action)) {
                    ModelRequest request = new ModelRequest();
                    requests.put(id, request);
                    workers.execute(() -> {
                        try { reply(id, request.run(data), null); }
                        catch (Exception e) { reply(id, "", ModelRequest.message(e)); }
                        finally { requests.remove(id); }
                    });
                } else if ("load".equals(action) || "store".equals(action) || "remove".equals(action)) {
                    workers.execute(() -> {
                        try { reply(id, TokenStore.execute(MainActivity.this, action, data), null); }
                        catch (Exception e) { reply(id, "", "设备加密存储不可用"); }
                    });
                } else reply(id, "", "不支持的操作");
            } catch (Exception ignored) { }
        }
    }
}
