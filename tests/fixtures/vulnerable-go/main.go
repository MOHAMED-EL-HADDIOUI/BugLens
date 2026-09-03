package main

import (
    "fmt"
    "os/exec"
)

const apiKey = "sk_live_51HxAb2K9f31234567890abcdef"
const password = "supersecret123"

func getUser(id string) {
    query := "SELECT * FROM users WHERE id = " + id
    db.Query(query)
    // format
    q := fmt.Sprintf("SELECT * FROM users WHERE name = '%s'", id)
    db.Exec(q)
}

func run(cmd string) {
    exec.Command("sh", "-c", cmd)
    exec.Command("ls " + cmd)
}

func weakToken() {
    token := fmt.Sprintf("%d", rand.Int())
    // insecure random near token
}
