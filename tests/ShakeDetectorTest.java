package cn.chuanma.game;

// Hardware-independent checks for the exact boundary and one-shot behavior.
public final class ShakeDetectorTest {
    private static final ShakeDetector detector = new ShakeDetector();
    private static float direction = 1;
    private static int hit(long now) {
        direction = -direction;
        return detector.sample(now, direction * 18, 10, direction * 6);
    }
    private static void verify(boolean ok) {
        if (!ok) throw new AssertionError();
    }
    private static void init() {
        detector.reset(0);
        detector.sample(10, 0, 9.81f, 0);
    }
    public static void main(String[] args) {
        init();
        for (int t = 300; t < 2300; t += 100) verify(hit(t) < 2000);
        verify(hit(2300) == 2000);
        for (int t = 2400; t <= 8200; t += 100) verify(hit(t) == -1);
        detector.sample(8900, 0, 9.81f, 0);
        for (int t = 9000; t < 11000; t += 100) verify(hit(t) < 2000);
        verify(hit(11000) == 2000);
        init();
        for (int t = 300; t <= 2100; t += 100) verify(hit(t) < 2000);
        verify(hit(2299) == 1999);
        verify(detector.sample(2800, 0, 9.81f, 0) == 0);
        for (int t = 2900; t <= 4200; t += 100) verify(hit(t) < 2000);
        detector.rolled(4280);
        for (int t = 4300; t < 8500; t += 100) verify(hit(t) < 2000);
        init();
        for (int t = 300; t <= 1800; t += 100) hit(t);
        detector.reset(1850);
        for (int t = 1900; t < 3900; t += 100) verify(hit(t) < 2000);
        init();
        for (int t = 300; t <= 7000; t += 100) {
            verify(detector.sample(t, t % 200 == 0 ? 9.81f : -9.81f, 0, 0) == -1);
        }
        init();
        for (int t = 300; t <= 7000; t += 100) verify(detector.sample(t, 18, 10, 6) < 2000);
        // A normal back-and-forth gesture should work on both low- and
        // high-rate sensors, even if adjacent samples differ very little.
        for (int step : new int[]{5, 10, 20, 50}) {
            init();
            int rolls = 0;
            for (int t = 250; t < 5500; t += step) {
                float lateral = (float)(16.5 * Math.sin(2 * Math.PI * 2.3 * t / 1000));
                if (detector.sample(t, lateral, 9.81f, 0) == 2000) {
                    verify(t >= 2250);
                    rolls++;
                }
            }
            if (rolls != 1) throw new AssertionError("sample interval " + step + " ms, rolls " + rolls);
        }
    }
}
