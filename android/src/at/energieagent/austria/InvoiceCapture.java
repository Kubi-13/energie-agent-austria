package at.energieagent.austria;

import java.util.Arrays;
import java.util.UUID;

/** One process-local, single-use handoff between the private camera and its requesting Activity. */
final class InvoiceCapture {
    static final InvoiceCapture PROCESS = new InvoiceCapture();

    static final class Ticket {
        final String token = UUID.randomUUID().toString();
        private boolean attached;
        private byte[] jpeg;

        private Ticket() {}
    }

    private Ticket pending;

    synchronized Ticket begin() {
        if (pending != null) throw new IllegalStateException("camera-busy");
        pending = new Ticket();
        return pending;
    }

    synchronized Ticket attach(String token) {
        if (pending == null || pending.attached || !pending.token.equals(token)) return null;
        pending.attached = true;
        return pending;
    }

    /** A successful offer transfers ownership of the buffer to the handoff. */
    synchronized boolean offer(Ticket ticket, byte[] jpeg) {
        if (ticket == null || ticket != pending || !ticket.attached || ticket.jpeg != null
                || jpeg == null || jpeg.length == 0 || jpeg.length > InvoicePolicy.MAX_JPEG_BYTES) return false;
        ticket.jpeg = jpeg;
        return true;
    }

    /** The caller takes ownership and clears the buffer after use. */
    synchronized byte[] take(Ticket ticket) {
        if (ticket == null || ticket != pending || ticket.jpeg == null) return null;
        byte[] jpeg = ticket.jpeg;
        ticket.jpeg = null;
        pending = null;
        return jpeg;
    }

    synchronized void cancel(Ticket ticket) {
        if (ticket == null || ticket != pending) return;
        if (ticket.jpeg != null) Arrays.fill(ticket.jpeg, (byte) 0);
        ticket.jpeg = null;
        pending = null;
    }
}
