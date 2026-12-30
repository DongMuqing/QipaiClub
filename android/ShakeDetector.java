package cn.chuanma.game;

// All times are elapsed milliseconds, taken from the sensor clock. A quiet
// gap ends the gesture even if the sensor stopped delivering samples.
final class ShakeDetector {
    static final int DURATION = 2000;
    private static final int MAX_GAP = 460;
    private long started = -1, lastHit = -1, previous = -1, mutedUntil;
    private boolean consumed;
    private float x, y, z;

    void reset(long now) {
        started = lastHit = previous = -1;
        consumed = false;
        mutedUntil = now + 200;
    }

    // A tap also consumes the current gesture, even with haptics disabled.
    void rolled(long now) {
        started = -1;
        lastHit = now;
        consumed = true;
    }

    // -1 = no UI change, 0 = cancelled, DURATION = roll exactly once.
    int sample(long now, float a, float b, float c) {
        // Compare movement across at least 50 ms. A 100–200 Hz sensor can
        // otherwise report tiny adjacent changes during a deliberate shake.
        if (previous >= 0 && now - previous < 50) return -1;
        float dx = a - x, dy = b - y, dz = c - z;
        x = a; y = b; z = c;
        boolean fresh = previous < 0 || now - previous > MAX_GAP;
        previous = now;
        int change = -1;
        if (lastHit >= 0 && now - lastHit > MAX_GAP) {
            if (started >= 0) change = 0;
            started = lastHit = -1;
            consumed = false;
        }
        if (fresh || now < mutedUntil || (lastHit >= 0 && now - lastHit < 80)) return change;
        // Reject steady gravity, a change in orientation, and sensor noise.
        if (a*a + b*b + c*c < 15.5f*15.5f || dx*dx + dy*dy + dz*dz < 9f) return change;
        lastHit = now;
        if (consumed) return change;
        if (started < 0) started = now;
        if (now - started >= DURATION) {
            rolled(now);
            return DURATION;
        }
        return Math.max(1, (int)(now - started));
    }
}
