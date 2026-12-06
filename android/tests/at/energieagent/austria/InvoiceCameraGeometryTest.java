package at.energieagent.austria;

/** Tests the production geometry with invented rectangles, not Android rendering
 * or camera pixels. The device preview must still be checked by the person.
 */
public final class InvoiceCameraGeometryTest {
    private static int passed;
    private static void check(boolean value, String message) { if (!value) throw new AssertionError(message); }
    private static void close(double actual, double expected, double tolerance, String message) {
        check(Math.abs(actual - expected) <= tolerance, message + ": " + actual + " / " + expected);
    }
    private static void test(String name, Runnable action) { action.run(); passed++;System.out.println("PASS " + name); }
    private static void rejects(Runnable action) {
        try {action.run();throw new AssertionError("Invalid geometry accepted");} catch (IllegalArgumentException expected) {}
    }
    private static void verify(int frameWidth, int frameHeight, int bufferWidth, int bufferHeight, int sensor, int display) {
        InvoiceCameraGeometry.Plan plan = InvoiceCameraGeometry.fit(frameWidth, frameHeight, bufferWidth, bufferHeight, sensor, display);
        check(plan.width > 0 && plan.width <= frameWidth && plan.height > 0 && plan.height <= frameHeight, "Fit escapes its frame");
        float[] m = plan.matrixValues();
        for (float value : m) check(!Float.isNaN(value) && !Float.isInfinite(value), "Non-finite matrix");
        close(m[6], 0, 0, "Perspective X");close(m[7], 0, 0, "Perspective Y");close(m[8], 1, 0, "Perspective denominator");
        int naturalWidth = sensor % 180 == 0 ? bufferWidth : bufferHeight;
        int naturalHeight = sensor % 180 == 0 ? bufferHeight : bufferWidth;
        double dx = (double) plan.width / naturalWidth, dy = (double) plan.height / naturalHeight;
        // Include TextureView's default stretch before applying our correction.
        double ax = m[0] * dx, ay = m[3] * dx, bx = m[1] * dy, by = m[4] * dy;
        double k = plan.pixelScale, eps = Math.max(1e-7, k * 1e-6);
        close(Math.hypot(ax, ay), k, eps, "X pixel scale");close(Math.hypot(bx, by), k, eps, "Y pixel scale");
        close(ax * bx + ay * by, 0, Math.max(1e-7, k * k * 1e-6), "Sheared pixel axes");
        check(ax * by - ay * bx > 0, "Mirrored image");
        close(m[0] * plan.width / 2.0 + m[1] * plan.height / 2.0 + m[2], plan.width / 2.0, .003, "Center X");
        close(m[3] * plan.width / 2.0 + m[4] * plan.height / 2.0 + m[5], plan.height / 2.0, .003, "Center Y");
        for (int x : new int[]{0,plan.width}) for (int y : new int[]{0,plan.height}) {
            double px = m[0] * x + m[1] * y + m[2], py = m[3] * x + m[4] * y + m[5];
            check(px >= -.003 && px <= plan.width + .003 && py >= -.003 && py <= plan.height + .003, "Preview corner cropped");
        }
        int orientedWidth = plan.relativeRotation % 180 == 0 ? bufferWidth : bufferHeight;
        int orientedHeight = plan.relativeRotation % 180 == 0 ? bufferHeight : bufferWidth;
        check(Math.abs((double) plan.width / orientedWidth - (double) plan.height / orientedHeight) <= 1.0 / Math.min(orientedWidth,orientedHeight) + 1e-8, "Fit ratio differs by more than pixel rounding");
    }
    public static void main(String[] args) {
        test("all sensor/display quarter turns preserve uniform pixels and the full centered frame", () -> {
            for (int sensor : new int[]{0,90,180,270}) for (int display : new int[]{0,90,180,270}) {
                verify(972,1496,1440,1080,sensor,display);verify(2007,442,1440,1080,sensor,display);
            }
        });
        test("natural portrait keeps TextureView sensor compensation instead of rotating it twice", () -> {
            for (int sensor : new int[]{90,270}) {
                InvoiceCameraGeometry.Plan p=InvoiceCameraGeometry.fit(900,1200,1600,1200,sensor,0);
                check(p.width==900&&p.height==1200,"Portrait frame changed");float[] m=p.matrixValues();
                close(m[0],1,1e-6,"Portrait X");close(m[4],1,1e-6,"Portrait Y");close(m[1],0,0,"Extra sensor rotation");close(m[3],0,0,"Extra sensor rotation");
            }
        });
        test("landscape uses a centered four-three rectangle and negative display rotation", () -> {
            InvoiceCameraGeometry.Plan p=InvoiceCameraGeometry.fit(2007,442,1440,1080,90,90);
            check(p.width==589&&p.height==442&&p.relativeRotation==0,"Landscape fit not bounded four-three");
            float[] m=p.matrixValues();check(m[1]>0&&m[3]<0&&m[0]==0&&m[4]==0,"Wrong landscape direction");
        });
        test("one-eighty rotation changes the matrix even with unchanged dimensions", () -> {
            InvoiceCameraGeometry.Plan a=InvoiceCameraGeometry.fit(972,1496,1440,1080,90,0),b=InvoiceCameraGeometry.fit(972,1496,1440,1080,90,180);
            check(a.width==b.width&&a.height==b.height,"180 altered bounds");check(a.matrixValues()[0]>0&&b.matrixValues()[0]<0&&b.matrixValues()[4]<0,"180 correction missing");
        });
        test("opposite landscape rotation has opposite signs", () -> {
            float[] a=InvoiceCameraGeometry.fit(2007,442,1440,1080,90,90).matrixValues(),b=InvoiceCameraGeometry.fit(2007,442,1440,1080,90,270).matrixValues();
            close(a[1],-b[1],1e-6,"Opposite X");close(a[3],-b[3],1e-6,"Opposite Y");
        });
        test("current intermediate view bounds remain undistorted while a new layout is pending", () -> {
            for (int display : new int[]{0,90,180,270}) {
                InvoiceCameraGeometry.Plan p=InvoiceCameraGeometry.transform(2007,442,1440,1080,90,display);
                float[] m=p.matrixValues();double dx=2007.0/1080,dy=442.0/1440;
                close(Math.hypot(m[0]*dx,m[3]*dx),Math.hypot(m[1]*dy,m[4]*dy),1e-6,"Transition stretches pixels");
            }
        });
        test("tiny and wide legal frames remain finite and within their parent", () -> {
            for (int[] frame : new int[][]{{1,1},{1,20000},{20000,1},{37,83},{4096,2160}})
                for(int display:new int[]{0,90,180,270})verify(frame[0],frame[1],1920,1080,90,display);
        });
        test("invalid sizes and non-quarter-turn orientations are rejected", () -> {
            rejects(()->InvoiceCameraGeometry.fit(0,100,100,100,90,0));rejects(()->InvoiceCameraGeometry.fit(100,20001,100,100,90,0));
            rejects(()->InvoiceCameraGeometry.fit(100,100,-1,100,90,0));rejects(()->InvoiceCameraGeometry.fit(100,100,100,100,45,0));
            rejects(()->InvoiceCameraGeometry.fit(100,100,100,100,90,360));
        });
        test("largest matching pair respects both existing pixel budgets", () -> {
            InvoiceCameraGeometry.Pair p=InvoiceCameraGeometry.select(new int[][]{{4000,3000},{1920,1440},{1280,960}},new int[][]{{1920,1440},{1920,1080},{1440,1080},{640,480}},4000000,1920L*1080);
            check(p!=null&&p.matchingAspect&&p.photoWidth==1920&&p.photoHeight==1440&&p.previewWidth==1440&&p.previewHeight==1080,"Unexpected matched sizes");
            check((long)p.photoWidth*p.photoHeight<=4000000&&(long)p.previewWidth*p.previewHeight<=1920L*1080,"Budget exceeded");
        });
        test("a shared ratio is preferred to an unmatched larger photo", () -> {
            InvoiceCameraGeometry.Pair p=InvoiceCameraGeometry.select(new int[][]{{2560,1440},{1920,1440}},new int[][]{{1440,1080},{640,480}},4000000,1920L*1080);
            check(p.matchingAspect&&p.photoWidth==1920&&p.previewWidth==1440,"Unmatched photo preferred");
        });
        test("without a shared ratio the closest bounded preview is explicitly marked fallback", () -> {
            InvoiceCameraGeometry.Pair p=InvoiceCameraGeometry.select(new int[][]{{1920,1440}},new int[][]{{1920,1080},{640,400}},4000000,1920L*1080);
            check(!p.matchingAspect&&p.photoWidth==1920&&p.previewWidth==640&&p.previewHeight==400,"Fallback not explicit/closest");
        });
        test("equal areas select deterministically and returned sizes do not retain mutable arrays", () -> {
            int[][] photos={{800,600},{600,800}},previews={{400,300},{300,400}};
            InvoiceCameraGeometry.Pair p=InvoiceCameraGeometry.select(photos,previews,1000000,1000000);check(p.photoWidth==800&&p.previewWidth==400,"Tie not deterministic");
            photos[0][0]=1;previews[0][0]=1;check(p.photoWidth==800&&p.previewWidth==400,"Mutable size retained");
        });
        test("malformed and out-of-budget sizes cannot become camera outputs", () -> {
            int[][] bad={null,{0,20},{-1,20},{20001,2},{1},{1,2,3},{4000,3000}};
            check(InvoiceCameraGeometry.select(bad,new int[][]{{640,480}},4000000,1920L*1080)==null,"Invalid photo accepted");
            check(InvoiceCameraGeometry.select(new int[][]{{1920,1440}},bad,4000000,1920L*1080)==null,"Invalid preview accepted");
            check(InvoiceCameraGeometry.select(null,new int[][]{{640,480}},4000000,1920L*1080)==null,"Missing list accepted");
            rejects(()->InvoiceCameraGeometry.select(new int[][]{{1,1}},new int[][]{{1,1}},0,1));
        });
        test("matrix callers cannot mutate the stored geometry plan", () -> {
            InvoiceCameraGeometry.Plan p=InvoiceCameraGeometry.fit(972,1496,1440,1080,90,0);float expected=p.matrixValues()[0];
            float[] first=p.matrixValues();first[0]=Float.NaN;check(p.matrixValues()[0]==expected,"Plan matrix mutable");
        });
        System.out.println("InvoiceCameraGeometry: "+passed+" checks passed; invented sizes and transforms, no Android/camera rendering.");
    }
}
