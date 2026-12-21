package io.github.vectormj.game;

import java.io.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.*;
import java.util.function.Function;

// Serves the game to the phones on the same Wi-Fi or hotspot, and passes messages between the people at a table.
// No internet needed. The phone app starts it in MainActivity; on a computer, main starts it and opens the browser.
public final class Lan {
  public static final int PORT = 47800;
  static final int MOST = 4 << 20; // the biggest message: a whole drawing
  final Function<String, InputStream> files; // null when there is no such file
  final Map<String, Map<String, Peer>> rooms = new HashMap<>();
  final SecureRandom random = new SecureRandom();

  public Lan(Function<String, InputStream> files) { this.files = files; }

  // java Lan.java <folder> serves the site from a folder while developing
  public static void main(String[] args) throws Exception {
    File root = args.length > 0 ? new File(args[0]) : null;
    try {
      new Lan(path -> {
        try { return root != null ? new FileInputStream(new File(root, path)) : Lan.class.getResourceAsStream("/site/" + path); }
        catch (IOException e) { return null; }
      }).start();
    } catch (BindException e) { // already running: open another window on it
      if (root == null) browse();
      return;
    }
    System.out.println("Game Table is open in your browser at http://127.0.0.1:" + PORT + "/\nKeep this window open while you play. Close it to stop.");
    if (root == null) browse();
  }

  static void browse() throws IOException {
    String url = "http://127.0.0.1:" + PORT + "/";
    if (System.getProperty("os.name").startsWith("Windows")) new ProcessBuilder("rundll32", "url.dll,FileProtocolHandler", url).start();
    else new ProcessBuilder("xdg-open", url).start();
  }

  public void start() throws IOException {
    ServerSocket server = new ServerSocket(PORT);
    new Thread(() -> {
      while (true) try { Socket s = server.accept(); spawn(() -> serve(s)); } catch (IOException e) {}
    }).start();
    spawn(() -> { // a phone that walks out of range stops answering, and is let go after 30 s
      while (true) {
        try { Thread.sleep(10000); } catch (InterruptedException e) { return; }
        List<Peer> all = new ArrayList<>();
        synchronized (rooms) { for (Map<String, Peer> room : rooms.values()) all.addAll(room.values()); }
        for (Peer p : all) p.frame(0x9, new byte[0]);
      }
    });
  }

  static void spawn(Runnable job) { Thread t = new Thread(job); t.setDaemon(true); t.start(); }

  void serve(Socket socket) {
    try (Socket s = socket) {
      s.setSoTimeout(30000);
      DataInputStream in = new DataInputStream(new BufferedInputStream(s.getInputStream()));
      OutputStream out = new BufferedOutputStream(s.getOutputStream());
      String[] request = line(in).split(" ");
      Map<String, String> head = new HashMap<>();
      for (String l; !(l = line(in)).isEmpty(); ) {
        int i = l.indexOf(':');
        if (i > 0) head.put(l.substring(0, i).trim().toLowerCase(Locale.ROOT), l.substring(i + 1).trim());
      }
      if (request.length < 2 || !request[0].equals("GET")) { reply(out, "405 Method Not Allowed", "text/plain", new byte[0]); return; }
      String path = request[1].replaceFirst("[?#].*", "");
      if (path.matches("/room/[\\w-]{1,40}") && "websocket".equalsIgnoreCase(head.get("upgrade")) && head.containsKey("sec-websocket-key")) {
        relay(s, in, out, path.substring(6), head.get("sec-websocket-key"));
        return;
      }
      if (path.equals("/lan.json")) { reply(out, "200 OK", "application/json", ("{\"port\":" + PORT + ",\"ips\":" + ips() + "}").getBytes(StandardCharsets.UTF_8)); return; }
      if (path.endsWith("/")) path += "index.html";
      InputStream file = path.contains("..") ? null : files.apply(path.substring(1));
      if (file == null) { reply(out, "404 Not Found", "text/plain", new byte[0]); return; }
      try (InputStream f = file) { reply(out, "200 OK", type(path), all(f)); }
    } catch (IOException e) {} // they went away
  }

  // A WebSocket per player. They send "to\nmessage", or "\nmessage" for everyone at the table, and get "from\nmessage".
  // Lines without a message: "=id" is you, "+id" joined, "-id" left.
  void relay(Socket s, DataInputStream in, OutputStream out, String name, String key) throws IOException {
    out.write(("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept(key) + "\r\n\r\n").getBytes(StandardCharsets.UTF_8));
    Peer me = new Peer(id(), s, out);
    me.text("=" + me.id);
    List<Peer> others;
    synchronized (rooms) {
      Map<String, Peer> room = rooms.get(name);
      if (room == null) rooms.put(name, room = new LinkedHashMap<>());
      others = new ArrayList<>(room.values());
      room.put(me.id, me);
    }
    for (Peer p : others) { me.text("+" + p.id); p.text("+" + me.id); }
    try {
      ByteArrayOutputStream message = new ByteArrayOutputStream();
      while (true) {
        int b0 = in.readUnsignedByte(), b1 = in.readUnsignedByte(), op = b0 & 0xf;
        long size = b1 & 0x7f;
        if (size == 126) size = in.readUnsignedShort();
        else if (size == 127) size = in.readLong();
        if (size < 0 || message.size() + size > MOST) break;
        byte[] mask = new byte[4], data = new byte[(int) size];
        if ((b1 & 0x80) != 0) in.readFully(mask);
        in.readFully(data);
        for (int i = 0; i < data.length; i++) data[i] ^= mask[i & 3];
        if (op == 0x8) break;
        if (op == 0x9) me.frame(0xA, data);
        if (op > 0x2) continue; // ping and pong
        message.write(data);
        if ((b0 & 0x80) == 0) continue; // more of it to come
        pass(name, me, message.toByteArray());
        message.reset();
      }
    } finally {
      List<Peer> left;
      synchronized (rooms) {
        Map<String, Peer> room = rooms.get(name);
        room.remove(me.id);
        if (room.isEmpty()) rooms.remove(name);
        left = new ArrayList<>(room.values());
      }
      for (Peer p : left) p.text("-" + me.id);
    }
  }

  void pass(String name, Peer from, byte[] message) {
    int cut = 0;
    while (cut < message.length && message[cut] != '\n') cut++;
    if (cut == message.length) return;
    String to = new String(message, 0, cut, StandardCharsets.ISO_8859_1);
    byte[] tag = from.id.getBytes(StandardCharsets.ISO_8859_1), out = new byte[tag.length + message.length - cut];
    System.arraycopy(tag, 0, out, 0, tag.length);
    System.arraycopy(message, cut, out, tag.length, message.length - cut); // keeps the \n
    List<Peer> targets = new ArrayList<>();
    synchronized (rooms) {
      Map<String, Peer> room = rooms.get(name);
      if (to.isEmpty()) targets.addAll(room.values());
      else if (room.containsKey(to)) targets.add(room.get(to));
    }
    for (Peer p : targets) if (p != from) p.frame(0x1, out);
  }

  static final class Peer {
    final String id;
    final Socket socket;
    final OutputStream out;

    Peer(String id, Socket socket, OutputStream out) { this.id = id; this.socket = socket; this.out = out; }

    void text(String s) { frame(0x1, s.getBytes(StandardCharsets.UTF_8)); }

    // writes on the sender's thread. A phone that stops reading holds up others for up to 30 s; give each a queue if that bites.
    synchronized void frame(int op, byte[] data) {
      try {
        out.write(0x80 | op);
        if (data.length < 126) out.write(data.length);
        else if (data.length < 65536) { out.write(126); out.write(data.length >> 8); out.write(data.length); }
        else { out.write(127); for (int i = 7; i >= 0; i--) out.write(i > 3 ? 0 : data.length >> (8 * i)); }
        out.write(data);
        out.flush();
      } catch (IOException e) {
        try { socket.close(); } catch (IOException x) {} // their own thread then tells the table
      }
    }
  }

  String id() {
    String abc = "abcdefghijkmnpqrstuvwxyz23456789";
    StringBuilder b = new StringBuilder();
    for (int i = 0; i < 10; i++) b.append(abc.charAt(random.nextInt(abc.length())));
    return b.toString();
  }

  // Base64 by hand, since java.util.Base64 needs Android 8 and this runs on Android 7
  static String accept(String key) throws IOException {
    byte[] h;
    try { h = MessageDigest.getInstance("SHA-1").digest((key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").getBytes(StandardCharsets.ISO_8859_1)); }
    catch (Exception e) { throw new IOException(e); }
    String abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    StringBuilder b = new StringBuilder();
    for (int i = 0; i < 20; i += 3) {
      int n = (h[i] & 255) << 16 | (h[i + 1] & 255) << 8 | (i + 2 < 20 ? h[i + 2] & 255 : 0);
      for (int j = 18; j >= 0; j -= 6) b.append(abc.charAt(n >> j & 63));
    }
    b.setCharAt(27, '=');
    return b.toString();
  }

  // the first address wins. A phone on Wi-Fi with its hotspot on too may show the wrong one.
  static String ips() {
    StringBuilder json = new StringBuilder("[");
    try {
      for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces())) {
        if (!n.isUp() || n.isLoopback() || n.getName().matches("(rmnet|ccmni|tun|dummy|docker|br-|veth|v4-).*")) continue; // mobile data, VPNs and containers can't reach the phones nearby
        for (InetAddress a : Collections.list(n.getInetAddresses()))
          if (a instanceof Inet4Address && a.isSiteLocalAddress()) json.append(json.length() > 1 ? "," : "").append('"').append(a.getHostAddress()).append('"');
      }
    } catch (SocketException e) {}
    return json.append(']').toString();
  }

  static String line(InputStream in) throws IOException {
    StringBuilder b = new StringBuilder();
    for (int c; (c = in.read()) != '\n'; ) {
      if (c < 0 || b.length() > 8192) throw new EOFException();
      if (c != '\r') b.append((char) c);
    }
    return b.toString();
  }

  static byte[] all(InputStream in) throws IOException {
    ByteArrayOutputStream b = new ByteArrayOutputStream();
    byte[] chunk = new byte[65536];
    for (int n; (n = in.read(chunk)) > 0; ) b.write(chunk, 0, n);
    return b.toByteArray();
  }

  static void reply(OutputStream out, String status, String type, byte[] body) throws IOException {
    out.write(("HTTP/1.1 " + status + "\r\nContent-Type: " + type + "\r\nContent-Length: " + body.length + "\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n").getBytes(StandardCharsets.UTF_8));
    out.write(body);
    out.flush();
  }

  static String type(String path) {
    switch (path.substring(path.lastIndexOf('.') + 1)) {
      case "html": return "text/html; charset=utf-8";
      case "js": return "text/javascript; charset=utf-8";
      case "css": return "text/css; charset=utf-8";
      case "json": return "application/json";
      case "webp": return "image/webp";
      case "png": return "image/png";
      case "svg": return "image/svg+xml";
      case "txt": return "text/plain; charset=utf-8";
      default: return "application/octet-stream";
    }
  }
}
