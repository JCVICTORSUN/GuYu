import java.io.*;
import java.util.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.util.zip.*;

/** Replay the Android streaming backup paths on an ordinary JDK 17. */
public final class Transfer {
    private static String digest(byte[] bytes) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }
    public static void main(String[] args) throws Exception {
        Map<String,byte[]> entries = new LinkedHashMap<>();
        try (ZipInputStream stream=new ZipInputStream(Files.newInputStream(Path.of(args[0])))) {
            ZipEntry entry;
            while ((entry=stream.getNextEntry())!=null) {
                byte[] bytes=stream.readNBytes(32*1024*1024+1);
                if (bytes.length>32*1024*1024 || entries.put(entry.getName(),bytes)!=null) throw new IOException();
                stream.closeEntry();
            }
        }
        if (!digest(entries.get("ledger.json")).equals(new String(entries.get("ledger.sha256"),"UTF-8"))) throw new IOException();
        try (ZipOutputStream archive=new ZipOutputStream(Files.newOutputStream(Path.of(args[1])))) {
            for (var pair:entries.entrySet()) {
                String name=pair.getKey();
                if (name.startsWith("images/") && !name.equals("images/"+digest(pair.getValue())+".webp")) throw new IOException();
                archive.setLevel(name.startsWith("images/")?0:6);
                archive.putNextEntry(new ZipEntry(name));
                archive.write(pair.getValue());
                archive.closeEntry();
            }
        }
        System.out.println("PASS Java ZipInputStream and ZipOutputStream " + entries.size() + " verified entries");
    }
}
