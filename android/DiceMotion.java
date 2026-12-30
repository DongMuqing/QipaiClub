package cn.chuanma.game;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import java.util.function.IntConsumer;

// Only progress and the completed gesture leave the native layer.
final class DiceMotion implements SensorEventListener {
    private final SensorManager manager;
    private final Sensor accelerometer;
    private final Vibrator motor;
    private final IntConsumer onProgress;
    private final ShakeDetector detector = new ShakeDetector();
    private boolean visible, enabled, listening;

    DiceMotion(Context context, IntConsumer onProgress) {
        this.onProgress = onProgress;
        manager = context.getSystemService(SensorManager.class);
        accelerometer = manager == null ? null : manager.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
        if (Build.VERSION.SDK_INT >= 31) {
            VibratorManager vm = context.getSystemService(VibratorManager.class);
            motor = vm == null ? null : vm.getDefaultVibrator();
        } else motor = context.getSystemService(Vibrator.class);
    }

    String enable(boolean value) {
        enabled = value;
        refresh();
        if (!value) cancel();
        return "{\"motion\":" + (accelerometer != null && (!visible || !enabled || listening))
            + ",\"vibrator\":" + hasMotor() + "}";
    }
    void resume(boolean value) {
        visible = value;
        refresh();
        if (!value) cancel();
    }
    private void refresh() {
        if (visible && enabled && accelerometer != null) {
            if (!listening) {
                detector.reset(SystemClock.elapsedRealtime());
                try { listening = manager.registerListener(this, accelerometer, SensorManager.SENSOR_DELAY_GAME); }
                catch (RuntimeException ignored) { listening = false; }
            }
        } else if (listening) {
            manager.unregisterListener(this);
            listening = false;
        }
    }
    private boolean hasMotor() {
        try { return motor != null && motor.hasVibrator(); }
        catch (RuntimeException ignored) { return false; }
    }
    private void cancel() {
        try { if (motor != null) motor.cancel(); } catch (RuntimeException ignored) { }
    }
    void feedback(String phase) {
        if ("stop".equals(phase)) { cancel(); return; }
        if ("roll".equals(phase) || "silentRoll".equals(phase)) {
            detector.rolled(SystemClock.elapsedRealtime());
            if ("silentRoll".equals(phase)) return;
        }
        if (!visible || !hasMotor()) return;
        try {
            if ("roll".equals(phase)) {
                long[] rhythm = {0,24,68,22,110,26,146,18};
                motor.vibrate(VibrationEffect.createWaveform(rhythm, -1));
            } else if ("settle".equals(phase) || "reveal".equals(phase)) {
                motor.vibrate(VibrationEffect.createOneShot("settle".equals(phase) ? 35 : 17, VibrationEffect.DEFAULT_AMPLITUDE));
            }
        } catch (RuntimeException ignored) { /* Device policy may block haptics. */ }
    }
    @Override public void onAccuracyChanged(Sensor sensor, int accuracy) { }
    @Override public void onSensorChanged(SensorEvent event) {
        if (!enabled || !visible || !listening) return;
        int ms = detector.sample(event.timestamp / 1000000L, event.values[0], event.values[1], event.values[2]);
        if (ms >= 0) onProgress.accept(ms);
    }
}
