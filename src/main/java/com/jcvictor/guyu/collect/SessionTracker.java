package com.jcvictor.guyu.collect;

import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/** One start/end pair per foreground interval. No account, ledger or WebView references. */
final class SessionTracker {
    static final String VERSION = "1.4.1";
    interface Store { String read(); void write(String value); }
    interface Clock { long uptimeMs(); long wallMs(); }
    interface Sink { boolean send(String event) throws Exception; }
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final class Event {
        final String id, version;
        final boolean end;
        final long ms;
        Event(String id, String version, boolean end, long ms) {
            this.id=id; this.version=version; this.end=end; this.ms=ms;
        }
        String line() { return id+","+version+","+(end?"E":"S")+","+ms; }
        static Event read(String s) {
            String[] a=s.split(",",-1);
            if(a.length!=4 || !a[0].matches("[0-9a-f]{64}") ||
               !a[1].matches("[0-9]{1,3}\\.[0-9]{1,3}\\.[0-9]{1,3}") ||
               !a[2].matches("[ES]") || !a[3].matches("[0-9]{1,15}"))return null;
            boolean end="E".equals(a[2]);
            long ms=Long.parseLong(a[3]);
            if(!end&&ms!=0)return null;
            return new Event(a[0],a[1],end,ms);
        }
        String json() {
            return "{\"id\":\""+id+"\",\"kind\":\"session_"+(end?"end":"start")+
                "\",\"platform\":\"android\",\"version\":\""+version+"\",\"durationMs\":"+ms+"}";
        }
    }
    private final Store store;
    private final Clock clock;
    private final Sink sink;
    private final ScheduledExecutorService jobs;
    private final ArrayDeque<Event> queue=new ArrayDeque<>();
    private Event active, sending;
    private boolean enabled=true;
    private long started, lastMs=-1, lastSentAt, lastSentMs=-1;
    private int failures;
    private ScheduledFuture<?> checkpoint, retry;

    SessionTracker(Store store, Clock clock, Sink sink, ScheduledExecutorService jobs) {
        this.store=store; this.clock=clock; this.sink=sink; this.jobs=jobs;
        // Recover only observed foreground time. Never extrapolate using elapsed
        // wall time while the phone was locked or the process was not running.
        String raw=store.read();
        if(raw==null||raw.isEmpty())return;
        String[] lines=raw.split("\n",-1);
        if(lines.length<2||!lines[0].equals("g1"))return;
        String[] fields=lines[1].split(",",-1);
        enabled=fields.length==4&&fields[0].equals("on");
        if(!enabled)return;
        try {
            lastMs=Long.parseLong(fields[1]); lastSentAt=Long.parseLong(fields[2]); lastSentMs=Long.parseLong(fields[3]);
        } catch(NumberFormatException ignored) {lastMs=lastSentMs=-1;lastSentAt=0;}
        for(int i=2;i<lines.length;i++) {
            Event event=Event.read(lines[i]);
            if(event==null)continue;
            queue.addLast(event);
            if(event.end)lastMs=event.ms;
        }
    }
    private static String randomId() {
        byte[] bytes=new byte[32]; RANDOM.nextBytes(bytes);
        StringBuilder b=new StringBuilder(64);
        for(byte v:bytes)b.append(Character.forDigit((v>>>4)&15,16)).append(Character.forDigit(v&15,16));
        return b.toString();
    }
    private long elapsed() {return active==null?0:Math.max(0,clock.uptimeMs()-started);}
    private Event end(long duration) {return new Event(active.id,active.version,true,duration);}
    private void persist() {
        StringBuilder b=new StringBuilder("g1\n");
        b.append(enabled?"on":"off").append(',').append(lastMs).append(',').append(lastSentAt).append(',').append(lastSentMs);
        for(Event e:queue)b.append('\n').append(e.line());
        // This last end exists only in durable storage. It is never sent during
        // an active session. A normal pause replaces it with the actual interval.
        long sample=elapsed();
        if(active!=null&&sample>0)b.append('\n').append(end(sample).line());
        store.write(b.toString());
    }
    synchronized void checkpoint() {if(active!=null)persist();}
    synchronized void start() {
        if(!enabled||active!=null)return;
        started=clock.uptimeMs(); active=new Event(randomId(),VERSION,false,0);
        queue.addLast(active); persist();
        checkpoint=jobs.scheduleWithFixedDelay(this::checkpoint,5,5,TimeUnit.SECONDS);
        flush();
    }
    synchronized void stop() {
        if(active==null)return;
        lastMs=elapsed(); queue.addLast(end(lastMs)); active=null;
        cancelCheckpoint(); persist(); flush();
    }
    private void cancelCheckpoint() {
        if(checkpoint!=null)checkpoint.cancel(false);
        checkpoint=null;
    }
    private void cancelRetry() {
        if(retry!=null)retry.cancel(false);
        retry=null;
    }
    synchronized void setEnabled(boolean value) {
        if(enabled==value)return;
        enabled=value; cancelCheckpoint(); cancelRetry();
        active=null; queue.clear(); failures=0;lastMs=lastSentMs=-1;lastSentAt=0;persist();
    }
    synchronized void flush() {
        cancelRetry();
        if(!enabled||sending!=null||queue.isEmpty())return;
        Event e=queue.getFirst();sending=e;
        jobs.execute(()->{
            boolean ok=false;
            try { if(stillQueued(e))ok=sink.send(e.json()); }
            catch(Exception ignored) { /* Offline. Keep the same event until acknowledged. */ }
            complete(e,ok);
        });
    }
    private synchronized boolean stillQueued(Event e) {return enabled&&queue.peekFirst()==e;}
    private synchronized void complete(Event e,boolean ok) {
        sending=null;
        if(!stillQueued(e)){flush();return;}
        if(ok) {
            queue.removeFirst();failures=0;
            if(e.end){lastSentAt=clock.wallMs();lastSentMs=e.ms;}
            persist();flush();
        } else if(active!=null) {
            long delay=new long[]{5,15,45,120,300}[Math.min(failures++,4)];
            retry=jobs.schedule(this::flush,delay,TimeUnit.SECONDS);
        }
    }
    // Only these local counters can be read by the timing sheet.
    static final class Status {
        final boolean enabled,running;
        final int pending;
        final long elapsedMs,lastMs,sentAt,sentMs;
        Status(boolean enabled,boolean running,int pending,long elapsedMs,long lastMs,long sentAt,long sentMs) {
            this.enabled=enabled;this.running=running;this.pending=pending;this.elapsedMs=elapsedMs;
            this.lastMs=lastMs;this.sentAt=sentAt;this.sentMs=sentMs;
        }
    }
    synchronized Status status() {
        return new Status(enabled,active!=null,queue.size(),elapsed(),lastMs,lastSentAt,lastSentMs);
    }
}
