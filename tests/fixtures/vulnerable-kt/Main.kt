const val API_KEY = "sk_live_51HxAb2K9f31234567890abcdef"
const val password = "supersecret123"

fun getUser(id: String) {
    val query = "SELECT * FROM users WHERE id = " + id
    db.execute(query)
}

fun run(cmd: String) {
    Runtime.getRuntime().exec("ls " + cmd)
}
