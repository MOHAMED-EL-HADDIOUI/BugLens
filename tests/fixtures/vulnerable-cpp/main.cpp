#include <string>
#include <cstdlib>

const std::string API_KEY = "sk_live_51HxAb2K9f31234567890abcdef";

void getUser(std::string id) {
    std::string query = "SELECT * FROM users WHERE id = " + id;
    db.execute(query);
}

void run(std::string cmd) {
    std::string c = "ls " + cmd;
    system(c.c_str());
}
