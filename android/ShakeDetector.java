package cn.chuanma.game;

// All times are elapsed milliseconds from the accelerometer clock. The first
// pulse arms the cup and the return movement rolls it, with no hold timer.
final class ShakeDetector {
    private static final int MIN_GAP = 85, MAX_GAP = 630;
    private long previous = -1, lastHit = -1, mutedUntil;
    private boolean consumed;
    private float x, y, z;

    void reset(long now) {
        previous = lastHit = -1;
        consumed = false;
        mutedUntil = now + 320;
    }

    // A tap consumes the gesture too, including when vibration is turned off.
    void rolled(long now) {
        lastHit = now;
        consumed = true;
        mutedUntil = now + 1300;
    }

    boolean sample(long now, float a, float b, float c) {
        // Compare across at least 50 ms so high-rate sensors see enough motion.
        if (previous >= 0 && now - previous < 50) return false;
        float dx = a - x, dy = b - y, dz = c - z;
        x = a; y = b; z = c;
        boolean fresh = previous < 0 || now - previous > 300;
        previous = now;
        if (lastHit >= 0 && now - lastHit > MAX_GAP) {
            lastHit = -1;
            consumed = false;
        }
        if (fresh) { lastHit = -1; consumed = false; return false; }
        // Ignore normal gravity, tilts and steady acceleration.
        if (a*a + b*b + c*c < 15.5f*15.5f || dx*dx + dy*dy + dz*dz < 9f) return false;
        if (lastHit >= 0 && now - lastHit < MIN_GAP) return false;
        if (consumed) { lastHit = now; return false; }
        if (now < mutedUntil) return false;
        if (lastHit < 0) { lastHit = now; return false; }
        rolled(now);
        return true;
    }
}
