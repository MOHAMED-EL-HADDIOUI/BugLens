let apiKey = "sk_live_51HxAb2K9f31234567890abcdef"
let password = "supersecret123"

func getUser(id: String) {
    let query = "SELECT * FROM users WHERE id = " + id
    db.execute(query)
}

func run(cmd: String) {
    let task = Process()
    task.launchPath = "/bin/sh"
    task.arguments = ["-c", cmd]
    task.launch()
}
