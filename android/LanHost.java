package cn.chuanma.game;

import android.content.Context;
import org.json.JSONArray;
import org.json.JSONObject;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.Inet4Address;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;

/** The LAN channel serves only the embedded game and the table endpoint. */
final class LanHost {
    private final String key = UUID.randomUUID().toString();
    private final ArrayBlockingQueue<JSONObject> queue = new ArrayBlockingQueue<>(40);
    private final Map<Integer, CompletableFuture<String>> jobs = new ConcurrentHashMap<>();
    private final AtomicInteger ticket = new AtomicInteger();
    private final Semaphore slots = new Semaphore(28);
    private final ExecutorService pool = Executors.newCachedThreadPool();
    private final byte[] page;
    private ServerSocket listen;
    private volatile boolean closed;

    LanHost(Context app) throws Exception {
        try (InputStream in = app.getAssets().open("index.html")) {
            ByteArrayOutputStream raw = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            for (int n; (n = in.read(buf)) > 0;) raw.write(buf,0,n);
            page = raw.toString("UTF-8").replace("/*SERVER*/", "window.chuanmaGuest=true;").getBytes(StandardCharsets.UTF_8);
        }
    }
    private static boolean local(InetAddress address) {
        return address instanceof Inet4Address && (address.isLoopbackAddress() || address.isSiteLocalAddress());
    }
    private static InetSocketAddress parseAddress(String address) throws Exception {
        if (!address.matches("(?:[0-9]{1,3}\\.){3}[0-9]{1,3}:[0-9]{5}")) throw new IOException();
        String[] parts = address.split(":");
        int port = Integer.parseInt(parts[1]);
        byte[] ip = new byte[4];
        String[] groups = parts[0].split("\\.");
        for (int i=0; i<4; i++) ip[i]=(byte) Integer.parseInt(groups[i]);
        InetAddress host=InetAddress.getByAddress(ip);
        if (!local(host) || !host.getHostAddress().equals(parts[0]) || port<18337 || port>18356) throw new IOException();
        return new InetSocketAddress(host,port);
    }
    String start() throws Exception {
        for(int port=18337; port<=18356; port++) {
            try { listen = new ServerSocket(port,30); break; } catch (IOException ignored) { }
        }
        if(listen==null) throw new IOException();
        ArrayList<String> addresses = new ArrayList<>();
        for (NetworkInterface iface: Collections.list(NetworkInterface.getNetworkInterfaces())) {
            if (!iface.isUp() || iface.isLoopback()) continue;
            for(InetAddress ip: Collections.list(iface.getInetAddresses())) {
                if (local(ip) && !ip.isLoopbackAddress()) {
                    String address=ip.getHostAddress()+":"+listen.getLocalPort();
                    if (iface.getName().startsWith("wlan")) addresses.add(0,address); else addresses.add(address);
                }
            }
        }
        addresses.add("127.0.0.1:"+listen.getLocalPort());
        pool.execute(() -> {
            while(!closed) {
                try {
                    Socket s=listen.accept();
                    if (!slots.tryAcquire()) { s.close();continue; }
                    pool.execute(() -> serve(s));
                } catch(Exception ignore) { break; }
            }
        });
        return new JSONObject().put("key",key).put("addresses",new JSONArray(addresses)).toString();
    }
    private static Map<String,String> headers(InputStream in) throws Exception {
        Map<String,String> out = new HashMap<>();
        StringBuilder line = new StringBuilder();
        for(int n=0; n<16384; n++) {
            int c=in.read();if(c<0)throw new IOException();
            if(c=='\r')continue;
            if(c!='\n'){line.append((char)c);continue;}
            String value=line.toString();line.setLength(0);
            if(value.isEmpty())return out;
            if(out.isEmpty()){out.put("_first",value);continue;}
            int pos=value.indexOf(':');if(pos<1)throw new IOException();
            String k=value.substring(0,pos).trim().toLowerCase(Locale.ROOT);
            if(k.equals("_first") || out.containsKey(k) && (k.equals("content-length")||k.equals("host")))throw new IOException();
            out.put(k,value.substring(pos+1).trim());
        }
        throw new IOException();
    }
    private static String content(InputStream in,Map<String,String> head,int limit) throws Exception {
        int n=Integer.parseInt(head.get("content-length"));
        if(n<1 || n>limit || head.containsKey("transfer-encoding")) throw new IOException();
        byte[] data=new byte[n];int offset=0;
        while(offset<n){int got=in.read(data,offset,n-offset);if(got<0)throw new IOException();offset+=got;}
        return new String(data,StandardCharsets.UTF_8);
    }
    private static void send(OutputStream out,byte[] data,boolean html) throws Exception {
        String head="HTTP/1.1 200 OK\r\nContent-Type: "+(html?"text/html":"application/json")+"; charset=utf-8\r\nContent-Length: "+data.length+"\r\nCache-Control: no-store\r\nX-Frame-Options: DENY\r\nX-Content-Type-Options: nosniff\r\nConnection: close\r\n\r\n";
        out.write(head.getBytes(StandardCharsets.US_ASCII));out.write(data);out.flush();
    }
    private void serve(Socket peer) {
        int id=ticket.incrementAndGet();
        try(Socket s=peer){
            if(!local(s.getInetAddress()))return;
            s.setSoTimeout(5000);s.setTcpNoDelay(true);
            InputStream in=new BufferedInputStream(s.getInputStream());OutputStream out=s.getOutputStream();
            Map<String,String> h=headers(in);
            String first=h.get("_first");String host=h.get("host");
            if(!parseAddress(host).equals(s.getLocalSocketAddress()))return;
            if("GET / HTTP/1.1".equals(first)){send(out,page,true);return;}
            if(!"POST /table HTTP/1.1".equals(first)||!"application/json".equals(h.get("content-type"))||!"chuanma".equals(h.get("x-table-client"))||!("http://"+host).equals(h.get("origin"))){
                out.write("HTTP/1.1 403 Forbidden\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".getBytes(StandardCharsets.US_ASCII));return;
            }
            String body=content(in,h,4096);
            CompletableFuture<String> response=new CompletableFuture<>();jobs.put(id,response);
            if(!queue.offer(new JSONObject().put("ticket",id).put("body",body)))return;
            send(out,response.get(5500,TimeUnit.MILLISECONDS).getBytes(StandardCharsets.UTF_8),false);
        } catch(Exception ignored){} finally {jobs.remove(id);slots.release();}
    }
    String sync(JSONObject data) throws Exception {
        if(closed||!key.equals(data.getString("key")))throw new IOException();
        JSONArray results=data.getJSONArray("results");
        for (int i=0;i<results.length();i++) {
            JSONObject r=results.getJSONObject(i);CompletableFuture<String> job=jobs.get(r.getInt("ticket"));
            if(job!=null)job.complete(r.getString("body"));
        }
        JSONObject first=queue.poll(1100,TimeUnit.MILLISECONDS);
        JSONArray batch=new JSONArray();if(first!=null)batch.put(first);
        while(batch.length()<6){JSONObject next=queue.poll();if(next==null)break;batch.put(next);}
        return batch.toString();
    }
    void close(){
        closed=true;
        try{if(listen!=null)listen.close();}catch(IOException ignored){}
        for(CompletableFuture<String> j:jobs.values()) j.complete("{\"gone\":true,\"error\":\"房间已解散\"}");
        queue.clear();pool.shutdown();
    }
    // Numeric private IPv4 endpoints only. LAN calls cannot be redirected to a model API.
    static String call(String address,String text) throws Exception {
        InetSocketAddress dest=parseAddress(address);
        byte[] data=text.getBytes(StandardCharsets.UTF_8);if(data.length>4096) throw new IOException();
        try (Socket s=new Socket()) {
            s.connect(dest,3500);s.setSoTimeout(6500);s.setTcpNoDelay(true);
            OutputStream out=s.getOutputStream();
            String header="POST /table HTTP/1.1\r\nHost: "+address+"\r\nOrigin: http://"+address+"\r\nX-Table-Client: chuanma\r\nContent-Type: application/json\r\nConnection: close\r\nContent-Length: "+data.length+"\r\n\r\n";
            out.write(header.getBytes(StandardCharsets.US_ASCII));out.write(data);out.flush();
            InputStream in=new BufferedInputStream(s.getInputStream());Map<String,String> head=headers(in);
            if(!head.get("_first").startsWith("HTTP/1.1 200 "))throw new IOException();
            return content(in,head,262144);
        }
    }
}
