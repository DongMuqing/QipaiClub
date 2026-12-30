package cn.chuanma.game;

public final class ShakeDetectorTest {
    private static final ShakeDetector detector = new ShakeDetector();
    private static float direction = 1;
    private static boolean hit(long now) {
        direction = -direction;
        return detector.sample(now, direction * 18, 10, direction * 6);
    }
    private static void verify(boolean ok) {
        if (!ok) throw new AssertionError();
    }
    private static void init() {
        detector.reset(0);
        detector.sample(250, 0, 9.81f, 0);
    }
    public static void main(String[] args) {
        for (int gap : new int[]{84, 85, 120, 260, 630, 631}) {
            init();
            verify(!hit(400));
            for (int t = 100; t <= gap-50; t += 100) verify(!detector.sample(400+t, 0, 9.81f, 0));
            verify(hit(400+gap) == (gap >= 85 && gap <= 630));
        }
        init();
        verify(!hit(400) && hit(500));
        for (int t = 600; t <= 3500; t += 100) verify(!hit(t));
        detector.sample(4400, 0, 9.81f, 0);
        verify(!hit(4500) && hit(4600));
        init();
        verify(!hit(400));
        detector.rolled(420);
        for (int t = 500; t <= 3000; t += 100) verify(!hit(t));
        init();
        verify(!hit(400));
        detector.reset(450);
        verify(!hit(500) && !hit(700) && !hit(850) && hit(950));
        init();
        for (int t = 300; t <= 7000; t += 100) {
            verify(!detector.sample(t, t % 200 == 0 ? 9.81f : -9.81f, 0, 0));
        }
        init();
        for (int t = 300; t <= 7000; t += 100) verify(!detector.sample(t, 18, 10, 6));
        for (int step : new int[]{5, 10, 20, 50}) {
            init();
            int rolls = 0;
            for (int t = 250; t < 5500; t += step) {
                float lateral = (float)(16.5 * Math.sin(2 * Math.PI * 2.3 * t / 1000));
                if (detector.sample(t, lateral, 9.81f, 0)) {
                    verify(t < 1250);
                    rolls++;
                }
            }
            if (rolls != 1) throw new AssertionError("sample interval " + step + " ms, rolls " + rolls);
        }
    }
}
