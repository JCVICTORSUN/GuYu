package com.jcvictor.guyu.collect;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ScheduledThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.BooleanSupplier;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** JVM-only. Exercises the production tracker with in-memory transport and clocks. */
public final class SessionTrackerTest {
    static final class Local implements SessionTracker.Clock, SessionTracker.Store {
        volatile String raw="";
        volatile long uptime=500,wall=1798540000000L;
        public String read(){return raw;}
        public void write(String value){raw=value;}
        public long uptimeMs(){return uptime;}
        public long wallMs(){return wall;}
    }
    static final Pattern FORMAT=Pattern.compile("\\{\"id\":\"([0-9a-f]{64})\",\"kind\":\"session_(start|end)\",\"platform\":\"android\",\"version\":\"1\\.4\\.1\",\"durationMs\":([0-9]+)\\}");
    static String check(String json, String kind,long ms){
        Matcher m=FORMAT.matcher(json);
        require(m.matches()&&m.group(2).equals(kind)&&Long.parseLong(m.group(3))==ms,"body or precision");
        return m.group(1);
    }
    static void require(boolean good,String msg){if(!good)throw new AssertionError(msg);}
    static void until(BooleanSupplier ready) throws Exception {
        long limit=System.nanoTime()+TimeUnit.SECONDS.toNanos(6);
        while(!ready.getAsBoolean()){require(System.nanoTime()<limit,"timeout");Thread.sleep(5);}
    }
    public static void main(String[] args)throws Exception{
        ScheduledThreadPoolExecutor pool=new ScheduledThreadPoolExecutor(2);
        pool.setRemoveOnCancelPolicy(true);
        try{
            Local l=new Local();
            List<String> out=new CopyOnWriteArrayList<>();
            SessionTracker a=new SessionTracker(l,l,out::add,pool);
            long[] durations={1,17,999,1000,3001,9999,10001,29000,29999,30000,30001,59999,60000,3600001,7200123};
            HashSet<String> ids=new HashSet<>();
            a.stop();
            for(long ms:durations){
                l.uptime+=1500000; // time spent outside the app
                a.start(); l.uptime+=ms/2; a.start(); a.checkpoint();
                l.wall-=3600000; l.uptime+=ms-ms/2;
                require(a.status().elapsedMs==ms,"elapsed");
                a.stop(); a.stop(); l.uptime+=70000;
                until(()->a.status().pending==0);
                require(a.status().lastMs==ms&&a.status().sentMs==ms&&!a.status().running,"last and sent");
                String start=check(out.get(out.size()-2),"start",0);
                require(ids.add(start)&&start.equals(check(out.get(out.size()-1),"end",ms)),"per-session ID");
            }
            require(out.size()==durations.length*2,"duplicate lifecycle callbacks");
            if(args.length==1)Files.write(Paths.get(args[0]),new ArrayList<>(out),StandardCharsets.UTF_8);

            Local offline=new Local();
            List<String> failed=new CopyOnWriteArrayList<>(),received=new CopyOnWriteArrayList<>();
            SessionTracker b=new SessionTracker(offline,offline,s->{failed.add(s);return false;},pool);
            b.start();offline.uptime+=29123;b.stop();
            until(()->failed.size()>0);require(b.status().pending==2,"offline retention");
            Thread.sleep(40);
            SessionTracker restored=new SessionTracker(offline,offline,received::add,pool);
            offline.uptime+=13000000;restored.start();
            until(()->restored.status().pending==0);
            require(received.size()==3&&received.get(0).equals(failed.get(0)),"preserve event id across restart");
            require(check(received.get(0),"start",0).equals(check(received.get(1),"end",29123)),"replay correct time");
            offline.uptime+=13;restored.stop();until(()->restored.status().pending==0);
            check(received.get(3),"end",13);

            Local interrupted=new Local();
            List<String> afterKill=new CopyOnWriteArrayList<>();
            SessionTracker c=new SessionTracker(interrupted,interrupted,afterKill::add,pool);
            c.start();until(()->c.status().pending==0);interrupted.uptime+=8781;c.checkpoint();
            require(afterKill.size()==1,"checkpoint must never close active interval");
            Local recovered=new Local();recovered.raw=interrupted.raw;
            c.setEnabled(false);
            recovered.wall+=86400000;recovered.uptime+=86400000;
            SessionTracker r=new SessionTracker(recovered,recovered,afterKill::add,pool);r.start();
            until(()->r.status().pending==0);require(afterKill.size()==3,"recovery");
            require(check(afterKill.get(0),"start",0).equals(check(afterKill.get(1),"end",8781)),"no downtime");
            r.setEnabled(false);r.start();r.flush();require(!r.status().enabled&&!r.status().running&&r.status().pending==0,"disabled");
            SessionTracker off=new SessionTracker(recovered,recovered,afterKill::add,pool);
            off.start();require(!off.status().enabled&&!off.status().running,"disable persists");

            Local retry=new Local();List<String> requests=new CopyOnWriteArrayList<>();
            AtomicBoolean first=new AtomicBoolean(true);
            SessionTracker rs=new SessionTracker(retry,retry,q->{
                requests.add(q);
                if(first.getAndSet(false))throw new java.io.IOException("response lost");
                return true;
            },pool);
            rs.start();until(()->requests.size()==1);
            until(()->{rs.flush();return rs.status().pending==0;});
            require(requests.size()==2&&requests.get(0).equals(requests.get(1)),"retry exact same event");
            retry.uptime+=217;rs.stop();until(()->rs.status().pending==0);check(requests.get(2),"end",217);

            Local blocking=new Local();CountDownLatch release=new CountDownLatch(1),started=new CountDownLatch(1);
            List<String> sent=new CopyOnWriteArrayList<>();
            SessionTracker d=new SessionTracker(blocking,blocking,q->{
                sent.add(q);started.countDown();return release.await(3,TimeUnit.SECONDS);
            },pool);
            d.start();require(started.await(3,TimeUnit.SECONDS),"sender started");
            blocking.uptime+=22222;d.stop();require(d.status().pending==2,"pause while network busy");
            d.setEnabled(false);d.setEnabled(true);d.start();blocking.uptime+=14;d.stop();
            release.countDown();until(()->d.status().pending==0);
            require(sent.size()==3,"in-flight ACK must not erase a new event");
            require(check(sent.get(1),"start",0).equals(check(sent.get(2),"end",14)),"re-enable exact");
            require(!sent.get(0).equals(sent.get(1)),"new id after disable");
            System.out.println("PASS native session clock: 15 exact intervals, no wall clock jumps, retries, offline recovery, checkpoints, opt-out, in-flight ACK, five-field whitelist");
        } finally {pool.shutdownNow();pool.awaitTermination(3,TimeUnit.SECONDS);}
    }
}
