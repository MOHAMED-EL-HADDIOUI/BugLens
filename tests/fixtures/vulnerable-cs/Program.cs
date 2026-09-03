using System;
using System.Data.SqlClient;

class Program {
    const string ApiKey = "sk_live_51HxAb2K9f31234567890abcdef";
    const string Password = "supersecret123";

    void GetUser(string id) {
        string query = "SELECT * FROM users WHERE id = " + id;
        var cmd = new SqlCommand(query, conn);
        cmd.ExecuteReader();
    }

    void Run(string cmd) {
        System.Diagnostics.Process.Start("sh", "-c " + cmd);
    }
}
