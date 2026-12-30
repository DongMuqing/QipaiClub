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

// Keep sensor samples in the Activity. The page only receives a single shake event.
final class DiceMotion implements SensorEventListener {
    private final SensorManager manager;
    private final Sensor accelerometer;
    private final Vibrator motor;
    private final Runnable onShake;
    private boolean visible, enabled, listening;
    private long previous, firstHit, mutedUntil;
    private float x, y, z;

    DiceMotion(Context context, Runnable onShake) {
        this.onShake = onShake;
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
                previous = firstHit = 0;
                mutedUntil = SystemClock.elapsedRealtime() + 320;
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
        if (!visible || !hasMotor()) return;
        try {
            if ("roll".equals(phase)) {
                mutedUntil = SystemClock.elapsedRealtime() + 1050;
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
        long now = SystemClock.elapsedRealtime();
        float a = event.values[0], b = event.values[1], c = event.values[2];
        float dx = a - x, dy = b - y, dz = c - z;
        x = a; y = b; z = c;
        long gap = now - previous;
        previous = now;
        if (now < mutedUntil || gap > 300) { firstHit = 0; return; }
        // Two distinct impulses within one gesture. Tilting a stationary phone
        // changes the axes, but hardly changes the total acceleration.
        float force2 = a*a + b*b + c*c;
        if (force2 < 15.5f*15.5f || dx*dx + dy*dy + dz*dz < 3.0f*3.0f) return;
        if (firstHit == 0 || now - firstHit > 630) { firstHit = now; return; }
        if (now - firstHit < 85) return;
        firstHit = 0;
        mutedUntil = now + 1300;
        onShake.run();
    }
}
