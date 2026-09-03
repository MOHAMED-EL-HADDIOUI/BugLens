import java.sql.*;

public class Main {
    // hardcoded secret
    private static final String API_KEY = "sk_live_51HxAb2K9f31234567890abcdef";
    private static final String password = "supersecret123";

    // SQL injection via concat
    public void getUser(String id) throws Exception {
        String query = "SELECT * FROM users WHERE id = " + id;
        Statement stmt = connection.createStatement();
        stmt.executeQuery(query);
    }

    // SQL via format
    public void getUser2(String name) throws Exception {
        String q = String.format("SELECT * FROM users WHERE name = '%s'", name);
        Statement s = connection.createStatement();
        s.execute(q);
    }

    // command injection
    public void run(String cmd) throws Exception {
        Runtime.getRuntime().exec("ls " + cmd);
        new ProcessBuilder("sh", "-c", cmd).start();
    }

    // weak crypto
    public void weak() {
        MessageDigest md = MessageDigest.getInstance("MD5");
        md.update(password.getBytes());
    }
}
