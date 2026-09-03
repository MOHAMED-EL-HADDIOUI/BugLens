const API_KEY: &str = "sk_live_51HxAb2K9f31234567890abcdef";
const PASSWORD: &str = "supersecret123";

fn get_user(id: &str) {
    let query = format!("SELECT * FROM users WHERE id = {}", id);
    conn.execute(&query);
    let q = "SELECT * FROM users WHERE id = ".to_owned() + id;
    conn.query(&q);
}

fn run(cmd: &str) {
    std::process::Command::new("sh").arg("-c").arg(cmd).spawn().unwrap();
}
