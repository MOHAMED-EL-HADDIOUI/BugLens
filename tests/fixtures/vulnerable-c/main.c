#include <stdio.h>
#include <stdlib.h>

const char* API_KEY = "sk_live_51HxAb2K9f31234567890abcdef";
const char* password = "supersecret123";

void getUser(char* id) {
    char query[256];
    sprintf(query, "SELECT * FROM users WHERE id = %s", id);
    // SQL injection via sprintf
}

void run(char* cmd) {
    char buf[256];
    sprintf(buf, "ls %s", cmd);
    system(buf);
}
